import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { db } from "@/lib/db";
import stripe from "@/lib/stripe";
import { routing } from "@/i18n/routing";
import {
  DEFAULT_ZONE,
  ZONE_COUNTRIES,
  isShippingZone,
  optionsForZone,
  type ShippingZone,
} from "@/lib/shipping";
import { getShippingRates } from "@/lib/shipping-server";
import { db as database } from "@/lib/db";
import {
  MAX_LINES,
  encodeLines,
  parseLines,
  totalQuantity,
} from "@/lib/cart";



// Stripe's own ceiling on `product_data.images`. Deliberately separate from
// MAX_ARTWORK_IMAGES: if the shop ever allows more images per listing, the
// extras simply do not reach the Checkout page.
const STRIPE_MAX_PRODUCT_IMAGES = 8;

function resolveBaseUrl(request: Request): string {
  if (process.env.NEXT_PUBLIC_BASE_URL) {
    return process.env.NEXT_PUBLIC_BASE_URL.replace(/\/$/, "");
  }

  const host = request.headers.get("host") || "localhost:3000";
  const protocol = process.env.NODE_ENV === "production" ? "https" : "http";
  return `${protocol}://${host}`;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    // The send-a-card service is its own path: the address and message are
    // already stored against a draft, so Stripe collects no address and the
    // postage and writing fee ride as line items.
    if (typeof body.cardDraftId === "string" && body.cardDraftId) {
      return cardCheckout(request, body);
    }

    // `items` is the cart. `artworkIds` and `artworkId` are the older shapes,
    // kept so a page open from before this change still checks out.
    const lines = parseLines(
      body.items ?? body.artworkIds ?? (body.artworkId ? [body.artworkId] : [])
    );

    const artworkIds = lines.map((line) => line.id);

    if (lines.length === 0) {
      return NextResponse.json(
        { message: "No artwork was selected" },
        { status: 400 }
      );
    }

    if (lines.length > MAX_LINES) {
      return NextResponse.json(
        { message: `A single order can hold at most ${MAX_LINES} different items` },
        { status: 400 }
      );
    }

    // The zone is chosen on this site because hosted Checkout cannot filter
    // shipping options by the address the buyer enters. Narrowing
    // `allowed_countries` to the zone is what keeps the two consistent.
    const zone: ShippingZone = isShippingZone(body.zone)
      ? body.zone
      : DEFAULT_ZONE;

    const locale =
      typeof body.locale === "string" &&
      (routing.locales as readonly string[]).includes(body.locale)
        ? body.locale
        : routing.defaultLocale;

    const artworks = await db.artwork.findMany({
      where: { id: { in: artworkIds } },
    });

    if (artworks.length !== artworkIds.length) {
      return NextResponse.json(
        { message: "Artwork not found" },
        { status: 404 }
      );
    }

    // Anything the owner has marked out of stock cannot be bought, so it has
    // to leave the cart before payment. Name them so the cart can say which.
    const sold = artworks.filter((artwork) => !artwork.inStock);

    if (sold.length > 0) {
      return NextResponse.json(
        {
          message: "Some items are no longer available",
          unavailable: sold.map((artwork) => ({
            id: artwork.id,
            title: artwork.title,
          })),
        },
        { status: 409 }
      );
    }

    const baseUrl = resolveBaseUrl(request);

    // Read from the database, never from the request: an amount sent by the
    // browser could be edited to zero.
    const rates = await getShippingRates();

    const shippingOptions = optionsForZone(
      zone,
      rates,
      totalQuantity(lines)
    ).map((option) => ({
      shipping_rate_data: {
        type: "fixed_amount" as const,
        display_name: option.label,
        fixed_amount: {
          amount: Math.round(option.amount * 100),
          currency: "eur",
        },
      },
    }));

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: artworks.map((artwork) => {
        const quantity =
          lines.find((line) => line.id === artwork.id)?.quantity ?? 1;

        const description =
          typeof artwork.description === "string"
            ? artwork.description
            : (artwork.description as { en?: string; bg?: string })?.en || "";

        return {
          price_data: {
            currency: "eur",
            product_data: {
              name: artwork.title,
              // Stripe rejects an empty string, so send the field only if set
              ...(description ? { description: description.slice(0, 500) } : {}),
              images: (artwork.images as { url?: string }[] | null)
                ?.map((image) => image?.url)
                .filter((url): url is string => typeof url === "string")
                .slice(0, STRIPE_MAX_PRODUCT_IMAGES),
            },
            unit_amount: Math.round(artwork.price * 100),
          },
          quantity,
        };
      }),
      mode: "payment",
      locale,
      // These are physical prints: without an address there is nothing to ship to.
      // Restricted to the chosen zone, so the rate below always matches where
      // the parcel is actually going.
      shipping_address_collection: {
        allowed_countries: ZONE_COUNTRIES[
          zone
        ] as Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry[],
      },
      // Bulgaria offers two; the rest of the EU one. Both are safe to show,
      // because every option here belongs to the same zone.
      shipping_options: shippingOptions,
      phone_number_collection: { enabled: true },
      success_url: `${baseUrl}/${locale}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:
        artworks.length === 1
          ? `${baseUrl}/${locale}/artwork/${artworks[0].slug}`
          : `${baseUrl}/${locale}/cart`,
      metadata: {
        // id:qty pairs, so the webhook records what was actually bought.
        artworkIds: encodeLines(lines),
        shippingZone: zone,
      },
    });

    return NextResponse.json({ sessionId: session.id, url: session.url });
  } catch (error) {
    console.error("Checkout error:", error);
    return NextResponse.json(
      { message: "Error creating checkout session" },
      { status: 500 }
    );
  }
}

/**
 * Checkout for one hand-written card.
 *
 * Everything chargeable is re-read from the draft row and the database: the
 * browser sends only the draft id.
 */
async function cardCheckout(
  request: Request,
  body: { cardDraftId?: unknown; locale?: unknown }
) {
  const draftId =
    typeof body.cardDraftId === "string" ? body.cardDraftId : "";

  if (!/^[0-9a-f]{32}$/.test(draftId)) {
    return NextResponse.json({ message: "Unknown card" }, { status: 400 });
  }

  const draft = await database.cardOrder.findUnique({
    where: { draftId },
    include: {
      artwork: { select: { id: true, title: true, slug: true, inStock: true, price: true, images: true } },
    },
  });

  if (!draft || draft.orderId) {
    return NextResponse.json({ message: "Unknown card" }, { status: 404 });
  }

  if (draft.expiresAt < new Date()) {
    return NextResponse.json(
      { message: "This card expired. Please fill the form again." },
      { status: 410 }
    );
  }

  if (!draft.artwork.inStock) {
    return NextResponse.json(
      { message: "That card is out of stock" },
      { status: 409 }
    );
  }

  const locale: Stripe.Checkout.SessionCreateParams.Locale =
    typeof body.locale === "string" &&
    (routing.locales as readonly string[]).includes(body.locale)
      ? (body.locale as Stripe.Checkout.SessionCreateParams.Locale)
      : (routing.defaultLocale as Stripe.Checkout.SessionCreateParams.Locale);

  const baseUrl = resolveBaseUrl(request);
  const money = (amount: number) => Math.round(amount * 100);

  const images = (draft.artwork.images as { url?: string }[] | null)
    ?.map((image) => image?.url)
    .filter((url): url is string => typeof url === "string")
    .slice(0, STRIPE_MAX_PRODUCT_IMAGES);

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ["card"],
    line_items: [
      {
        price_data: {
          currency: "eur",
          product_data: { name: draft.artwork.title, ...(images?.length ? { images } : {}) },
          unit_amount: money(draft.artwork.price),
        },
        quantity: 1,
      },
      {
        price_data: {
          currency: "eur",
          product_data: { name: "Hand-writing and handling" },
          unit_amount: money(draft.serviceFee),
        },
        quantity: 1,
      },
      {
        price_data: {
          currency: "eur",
          product_data: { name: `Postage to ${draft.country}` },
          unit_amount: money(draft.postage),
        },
        quantity: 1,
      },
    ],
    mode: "payment",
    locale,
    // No address collection: the card goes to an address already given on this
    // site, which may not be the buyer's at all.
    success_url: `${baseUrl}/${locale}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/${locale}/send-a-card`,
    metadata: {
      cardDraftId: draftId,
      artworkIds: `${draft.artworkId}:1`,
    },
  });

  return NextResponse.json({ sessionId: session.id, url: session.url });
}
