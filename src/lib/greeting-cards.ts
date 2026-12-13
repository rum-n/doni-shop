import { ZONE_COUNTRIES } from "@/lib/shipping";

/**
 * The "send a card" service: pick a card, write a message, and it is
 * hand-written and posted for you.
 *
 * Separate from buying a card blank, which goes through the normal cart.
 */

export const CARD_CATEGORY = "greeting-cards";

/** Roughly what fits inside a card in handwriting. */
export const MAX_MESSAGE_LENGTH = 300;

/** Optional, and shown as "signed from". */
export const MAX_SENDER_LENGTH = 60;

/** Unpaid drafts are swept after this. */
export const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Pricing, editable in Admin → Site Settings → Send a card.
 *
 * PLACEHOLDERS — set real amounts before taking orders. Postage here is a
 * letter, not the parcel rates the shop uses for prints.
 */
export interface CardServiceSettings {
  /** Writing and handling, on top of the card's own price. */
  serviceFee: number;
  /** Postage for a single card, within Bulgaria. */
  postageBg: number;
  /** Postage for a single card, elsewhere in the EU. */
  postageEu: number;
}

export const DEFAULT_CARD_SETTINGS: CardServiceSettings = {
  serviceFee: 4,
  postageBg: 2,
  postageEu: 4,
};

export function readCardSettings(value: unknown): CardServiceSettings {
  if (!value || typeof value !== "object") return { ...DEFAULT_CARD_SETTINGS };

  const raw = value as Record<string, unknown>;
  const pick = (key: keyof CardServiceSettings): number => {
    const n = Number(raw[key]);
    return Number.isFinite(n) && n >= 0 ? n : DEFAULT_CARD_SETTINGS[key];
  };

  return {
    serviceFee: pick("serviceFee"),
    postageBg: pick("postageBg"),
    postageEu: pick("postageEu"),
  };
}

export function parseCardSettings(value: unknown): CardServiceSettings | null {
  if (!value || typeof value !== "object") return null;

  const raw = value as Record<string, unknown>;
  const out = {} as CardServiceSettings;

  for (const key of ["serviceFee", "postageBg", "postageEu"] as const) {
    const n = Number(raw[key]);
    // Zero is legitimate: it means that part is free.
    if (!Number.isFinite(n) || n < 0 || n > 1000) return null;
    out[key] = Math.round(n * 100) / 100;
  }

  return out;
}

/** Every country the card service posts to. */
export const CARD_COUNTRIES = [
  ...ZONE_COUNTRIES.bg,
  ...ZONE_COUNTRIES.eu,
].sort();

export function postageFor(
  country: string,
  settings: CardServiceSettings
): number {
  return country.toUpperCase() === "BG"
    ? settings.postageBg
    : settings.postageEu;
}

export interface CardDraftInput {
  artworkId: string;
  message: string;
  senderName?: string;
  sendToBuyer?: boolean;
  recipientName: string;
  line1: string;
  line2?: string;
  city: string;
  postalCode: string;
  country: string;
}

export type DraftProblem =
  | "artwork"
  | "message"
  | "messageLength"
  | "recipientName"
  | "line1"
  | "city"
  | "postalCode"
  | "country";

/**
 * Validates a submitted draft.
 *
 * Returns the cleaned values, or the first field that is wrong so the form can
 * say which. The address is always required: when the buyer sends it to
 * themselves it is simply their own, which keeps one code path instead of two.
 */
export function validateDraft(
  input: unknown
): { ok: true; value: Required<Omit<CardDraftInput, "line2" | "senderName">> & { line2: string; senderName: string } }
  | { ok: false; problem: DraftProblem } {
  const raw = (input ?? {}) as Record<string, unknown>;
  const str = (key: string, max = 120): string =>
    typeof raw[key] === "string" ? (raw[key] as string).trim().slice(0, max) : "";

  const artworkId = str("artworkId", 24);
  if (!/^[0-9a-fA-F]{24}$/.test(artworkId)) return { ok: false, problem: "artwork" };

  // Collapse runs of blank lines, but keep the shape the writer intended.
  const message = str("message", MAX_MESSAGE_LENGTH + 1).replace(/\n{3,}/g, "\n\n");
  if (!message) return { ok: false, problem: "message" };
  if (message.length > MAX_MESSAGE_LENGTH) {
    return { ok: false, problem: "messageLength" };
  }

  const recipientName = str("recipientName");
  if (!recipientName) return { ok: false, problem: "recipientName" };

  const line1 = str("line1");
  if (!line1) return { ok: false, problem: "line1" };

  const city = str("city");
  if (!city) return { ok: false, problem: "city" };

  const postalCode = str("postalCode", 20);
  if (!postalCode) return { ok: false, problem: "postalCode" };

  const country = str("country", 2).toUpperCase();
  if (!CARD_COUNTRIES.includes(country)) return { ok: false, problem: "country" };

  return {
    ok: true,
    value: {
      artworkId,
      message,
      senderName: str("senderName", MAX_SENDER_LENGTH),
      sendToBuyer: raw.sendToBuyer === true,
      recipientName,
      line1,
      line2: str("line2"),
      city,
      postalCode,
      country,
    },
  };
}
