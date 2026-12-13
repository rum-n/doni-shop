"use client";

import { useTranslations } from "next-intl";
import { MAX_LINE_QUANTITY } from "@/lib/cart";

/**
 * Minus / value / plus.
 *
 * Buttons rather than a number input: a free-text number field invites typos
 * and needs its own validation, and nobody types a quantity they can click.
 */
export default function QuantityStepper({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (next: number) => void;
  /** What is being counted, for screen readers. */
  label: string;
}) {
  const t = useTranslations("Cart");
  const atMax = value >= MAX_LINE_QUANTITY;

  const button =
    "flex h-8 w-8 items-center justify-center rounded-full border border-line text-ink-soft transition-colors hover:border-line-strong hover:bg-surface-sunken disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={() => onChange(value - 1)}
        aria-label={`${t("decrease")}: ${label}`}
        className={button}
      >
        <span aria-hidden>−</span>
      </button>

      <span
        aria-live="polite"
        className="min-w-6 text-center text-sm tabular-nums text-ink"
      >
        {value}
      </span>

      <button
        type="button"
        onClick={() => onChange(value + 1)}
        disabled={atMax}
        aria-label={`${t("increase")}: ${label}`}
        title={atMax ? t("maxReached", { max: MAX_LINE_QUANTITY }) : undefined}
        className={button}
      >
        <span aria-hidden>+</span>
      </button>
    </div>
  );
}
