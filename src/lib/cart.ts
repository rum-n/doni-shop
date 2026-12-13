/**
 * Cart lines and quantities.
 *
 * Shared by the browser cart, the checkout route and the webhook, so all three
 * agree on what a quantity may be and how the order is encoded for Stripe.
 */

/** Per line. A cap stops a typo becoming a 500-card order. */
export const MAX_LINE_QUANTITY = 10;

/**
 * Distinct artworks per order.
 *
 * Stripe caps a metadata value at 500 characters. Each entry is a 24-character
 * ObjectId, a colon, up to two digits and a separator — 28 at worst — so this
 * many always fit.
 */
export const MAX_LINES = 17;

export interface CartLine {
  id: string;
  quantity: number;
}

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

/** Clamps anything the client sends to a usable quantity, or null if unusable. */
export function parseQuantity(value: unknown): number | null {
  const n = Number(value);

  if (!Number.isInteger(n) || n < 1) return null;

  return Math.min(n, MAX_LINE_QUANTITY);
}

/**
 * Normalises whatever the browser posted into validated lines.
 *
 * Accepts the current `[{ id, quantity }]` shape and the older plain id array,
 * so a page still open from before the change keeps working.
 */
export function parseLines(input: unknown): CartLine[] {
  const raw = Array.isArray(input) ? input : [];
  const byId = new Map<string, number>();

  for (const entry of raw) {
    const id =
      typeof entry === "string"
        ? entry
        : typeof (entry as CartLine)?.id === "string"
        ? (entry as CartLine).id
        : "";

    if (!OBJECT_ID.test(id)) continue;

    const quantity =
      typeof entry === "string" ? 1 : parseQuantity((entry as CartLine).quantity) ?? 1;

    // A repeated id is one line, not two.
    byId.set(id, Math.min((byId.get(id) ?? 0) + quantity, MAX_LINE_QUANTITY));
  }

  return [...byId.entries()].map(([id, quantity]) => ({ id, quantity }));
}

/** `id:qty,id:qty` — compact enough to survive Stripe's metadata limit. */
export function encodeLines(lines: CartLine[]): string {
  return lines.map((l) => `${l.id}:${l.quantity}`).join(",");
}

/** Reads back what `encodeLines` wrote, tolerating the older bare-id format. */
export function decodeLines(value: string | null | undefined): CartLine[] {
  if (!value) return [];

  return value
    .split(",")
    .map((part) => {
      const [id, qty] = part.trim().split(":");
      if (!OBJECT_ID.test(id ?? "")) return null;
      return { id: id!, quantity: parseQuantity(qty) ?? 1 };
    })
    .filter((l): l is CartLine => l !== null);
}

/** Total items, not lines — what postage and the cart badge care about. */
export function totalQuantity(lines: { quantity: number }[]): number {
  return lines.reduce((sum, l) => sum + l.quantity, 0);
}
