"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "react-hot-toast";
import { useCart, type CartItem } from "@/components/CartProvider";
import QuantityStepper from "@/components/QuantityStepper";
import { MAX_LINE_QUANTITY } from "@/lib/cart";

export default function AddToCartButton({
  item,
  inStock,
}: {
  item: CartItem;
  inStock: boolean;
}) {
  const t = useTranslations("Cart");
  const { add, remove, has, ready } = useCart();
  const [quantity, setQuantity] = useState(1);

  const inCart = has(item.id);

  if (!inStock) return null;

  return (
    <div className="space-y-3">
      {/* Choose the number before adding. Cards especially are bought several
          at a time, and the cart is otherwise the only place to change it. */}
      {!inCart && (
        <div className="flex items-center justify-between gap-4">
          <span className="meta-text">{t("quantity")}</span>
          <QuantityStepper
            value={quantity}
            label={item.title}
            onChange={(next) =>
              setQuantity(Math.min(Math.max(next, 1), MAX_LINE_QUANTITY))
            }
          />
        </div>
      )}

      <button
        onClick={() => {
          if (inCart) {
            remove(item.id);
            toast.success(t("removed", { title: item.title }));
            setQuantity(1);
          } else {
            add({ ...item, quantity });
            toast.success(t("added", { title: item.title }));
          }
        }}
        disabled={!ready}
        className="btn btn-secondary btn-block"
      >
        {inCart ? t("removeFromCart") : t("addToCart")}
      </button>
    </div>
  );
}
