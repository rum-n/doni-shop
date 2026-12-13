"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  DEFAULT_ZONE,
  isShippingZone,
  type ShippingZone,
} from "@/lib/shipping";
import { MAX_LINE_QUANTITY, parseQuantity } from "@/lib/cart";

export interface CartItem {
  id: string;
  slug: string;
  title: string;
  /** Per unit. */
  price: number;
  image: string | null;
  quantity: number;
}

interface CartContextValue {
  items: CartItem[];
  /** False until the stored cart has been read, so the UI can avoid flicker. */
  ready: boolean;
  /** Items, not lines — two of one print counts as two. */
  count: number;
  /** Lines, for "3 items in 2 products" style copy. */
  lineCount: number;
  total: number;
  /** Adds the item, or increases an existing line by its quantity. */
  add: (item: CartItem) => void;
  /** Sets a line's quantity outright; 0 or less removes it. */
  setQuantity: (id: string, quantity: number) => void;
  remove: (id: string) => void;
  clear: () => void;
  has: (id: string) => boolean;
  /** Replaces the cart wholesale, used after re-checking stock and prices. */
  replace: (items: CartItem[]) => void;
  /**
   * Where the order ships. Chosen here rather than in Stripe because hosted
   * Checkout cannot vary its shipping options by the address entered.
   */
  zone: ShippingZone;
  setZone: (zone: ShippingZone) => void;
}

const STORAGE_KEY = "doni-shop-cart";
const ZONE_KEY = "doni-shop-zone";

const CartContext = createContext<CartContextValue | null>(null);

function isCartItem(value: unknown): value is CartItem {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Partial<CartItem>;
  return (
    typeof item.id === "string" &&
    typeof item.slug === "string" &&
    typeof item.title === "string" &&
    typeof item.price === "number"
  );
}

/**
 * Carts saved before quantities existed have no `quantity` field. Reading one
 * must not drop it, so the missing value becomes 1.
 */
function withQuantity(item: CartItem): CartItem {
  return { ...item, quantity: parseQuantity(item.quantity) ?? 1 };
}

/**
 * Holds the cart in localStorage. Every piece in the shop is one of a kind, so
 * a cart is a set of artwork ids with no quantities: adding something twice is
 * the same as adding it once.
 */
export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [zone, setZoneState] = useState<ShippingZone>(DEFAULT_ZONE);
  const [ready, setReady] = useState(false);

  // Read once on mount. Storage can be unavailable (private windows, blocked
  // site data) or hold something we did not write, so never trust it.
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);

      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setItems(parsed.filter(isCartItem).map(withQuantity));
        }
      }

      const storedZone = window.localStorage.getItem(ZONE_KEY);
      if (isShippingZone(storedZone)) {
        setZoneState(storedZone);
      }
    } catch {
      // An unreadable cart is an empty cart, not a broken page.
    } finally {
      setReady(true);
    }
  }, []);

  // Persist after the first read, so an unreadable load cannot wipe the cart.
  useEffect(() => {
    if (!ready) return;

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Out of quota or blocked: the cart still works for this page view.
    }
  }, [items, ready]);

  const add = useCallback((item: CartItem) => {
    const adding = parseQuantity(item.quantity) ?? 1;

    setItems((current) => {
      const existing = current.find((line) => line.id === item.id);

      if (!existing) return [...current, { ...item, quantity: adding }];

      // Already in the cart: top it up rather than silently doing nothing.
      return current.map((line) =>
        line.id === item.id
          ? {
              ...line,
              quantity: Math.min(line.quantity + adding, MAX_LINE_QUANTITY),
            }
          : line
      );
    });
  }, []);

  const setQuantity = useCallback((id: string, quantity: number) => {
    if (quantity < 1) {
      setItems((current) => current.filter((line) => line.id !== id));
      return;
    }

    const next = Math.min(quantity, MAX_LINE_QUANTITY);

    setItems((current) =>
      current.map((line) =>
        line.id === id ? { ...line, quantity: next } : line
      )
    );
  }, []);

  const remove = useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const replace = useCallback((next: CartItem[]) => setItems(next), []);

  const setZone = useCallback((next: ShippingZone) => {
    setZoneState(next);
    try {
      window.localStorage.setItem(ZONE_KEY, next);
    } catch {
      // Remembering the choice is a convenience, not a requirement.
    }
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      ready,
      count: items.reduce((sum, item) => sum + item.quantity, 0),
      lineCount: items.length,
      total: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
      add,
      setQuantity,
      remove,
      clear,
      has: (id: string) => items.some((item) => item.id === id),
      replace,
      zone,
      setZone,
    }),
    [items, ready, add, setQuantity, remove, clear, replace, zone, setZone]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error("useCart must be used inside a CartProvider");
  }

  return context;
}
