import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  CARD_CATEGORY,
  DRAFT_TTL_MS,
  postageFor,
  validateDraft,
} from "@/lib/greeting-cards";
import { getCardSettings } from "@/lib/card-service-server";

/**
 * Stores a card draft before payment.
 *
 * Public by necessity — it runs before there is an order or a customer. The
 * returned `draftId` is unguessable and is the only handle on the row, which
 * holds a private message and a third party's address; nothing reads it back
 * except the admin, after payment.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = validateDraft(body);

    if (!parsed.ok) {
      return NextResponse.json(
        { message: "Please check the form", problem: parsed.problem },
        { status: 400 }
      );
    }

    const draft = parsed.value;

    const artwork = await db.artwork.findUnique({
      where: { id: draft.artworkId },
      select: { id: true, category: true, inStock: true, price: true },
    });

    if (!artwork || artwork.category !== CARD_CATEGORY) {
      return NextResponse.json(
        { message: "That is not a greeting card", problem: "artwork" },
        { status: 400 }
      );
    }

    if (!artwork.inStock) {
      return NextResponse.json(
        { message: "That card is out of stock", problem: "artwork" },
        { status: 409 }
      );
    }

    // Priced from the database, never from the request.
    const settings = await getCardSettings();
    const postage = postageFor(draft.country, settings);

    // Opportunistic sweep: abandoned drafts hold personal data, so they should
    // not accumulate. Cheap enough to do on the way past.
    db.cardOrder
      .deleteMany({ where: { orderId: null, expiresAt: { lt: new Date() } } })
      .catch((error) => console.error("Could not sweep old drafts:", error));

    const draftId = randomBytes(16).toString("hex");

    await db.cardOrder.create({
      data: {
        draftId,
        artworkId: artwork.id,
        message: draft.message,
        senderName: draft.senderName || null,
        sendToBuyer: draft.sendToBuyer,
        recipientName: draft.recipientName,
        line1: draft.line1,
        line2: draft.line2 || null,
        city: draft.city,
        postalCode: draft.postalCode,
        country: draft.country,
        serviceFee: settings.serviceFee,
        postage,
        expiresAt: new Date(Date.now() + DRAFT_TTL_MS),
      },
    });

    return NextResponse.json({
      draftId,
      // So the page can show the total it is about to charge.
      price: {
        card: artwork.price,
        serviceFee: settings.serviceFee,
        postage,
        total:
          Math.round((artwork.price + settings.serviceFee + postage) * 100) / 100,
      },
    });
  } catch (error) {
    console.error("Could not store the card draft:", error);
    return NextResponse.json(
      { message: "Could not save your card" },
      { status: 500 }
    );
  }
}
