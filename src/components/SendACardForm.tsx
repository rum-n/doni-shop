"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "react-hot-toast";
import type { Artwork } from "@/types/Artwork";
import {
  CARD_COUNTRIES,
  MAX_MESSAGE_LENGTH,
  MAX_SENDER_LENGTH,
  postageFor,
  type CardServiceSettings,
} from "@/lib/greeting-cards";

interface Props {
  cards: Artwork[];
  settings: CardServiceSettings;
}

const EMPTY = {
  message: "",
  senderName: "",
  recipientName: "",
  line1: "",
  line2: "",
  city: "",
  postalCode: "",
  country: "BG",
};

/**
 * Pick a card, write the message, say where it goes, pay.
 *
 * The draft is stored server-side before Stripe, because the message and the
 * recipient's address cannot travel through Checkout — and the price shown
 * here is confirmed by the server, which re-reads it from the database.
 */
export default function SendACardForm({ cards, settings }: Props) {
  const t = useTranslations("SendACard");
  const params = useParams();
  const locale = (params?.locale as string) || "en";

  const [cardId, setCardId] = useState(cards[0]?.id ?? "");
  const [sendToBuyer, setSendToBuyer] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const card = useMemo(
    () => cards.find((c) => c.id === cardId) ?? cards[0],
    [cards, cardId]
  );

  const postage = postageFor(form.country, settings);
  const total = card ? card.price + settings.serviceFee + postage : 0;
  const left = MAX_MESSAGE_LENGTH - form.message.length;

  const set = (key: keyof typeof EMPTY, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!card) return;

    setIsSubmitting(true);

    try {
      const draftResponse = await fetch("/api/cards/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, artworkId: card.id, sendToBuyer }),
      });

      const draft = await draftResponse.json();

      if (!draftResponse.ok) {
        // The server names the field, so the message can be specific.
        const key = draft.problem as string | undefined;
        toast.error(key ? t(`errors.${key}`) : t("errors.generic"));
        return;
      }

      const checkout = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardDraftId: draft.draftId, locale }),
      });

      const session = await checkout.json();

      if (!checkout.ok || !session.url) {
        toast.error(session.message || t("errors.generic"));
        return;
      }

      window.location.assign(session.url);
      return;
    } catch (error) {
      console.error("Could not start the card checkout:", error);
      toast.error(t("errors.generic"));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (cards.length === 0) {
    return <p className="py-12 text-center font-light text-ink-muted">{t("noCards")}</p>;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-10">
      {/* 1 — the card */}
      <section>
        <h2 className="section-title mb-4">{t("step1")}</h2>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {cards.map((option) => {
            const selected = option.id === cardId;
            return (
              <li key={option.id}>
                <button
                  type="button"
                  onClick={() => setCardId(option.id)}
                  aria-pressed={selected}
                  className={`media-frame aspect-square w-full border-2 transition-all ${
                    selected
                      ? "border-accent shadow-card-hover"
                      : "border-transparent opacity-70 hover:opacity-100"
                  }`}
                >
                  {option.images?.[0] && (
                    <Image
                      src={option.images[0].url}
                      alt={option.title}
                      fill
                      sizes="(max-width: 640px) 50vw, 33vw"
                      className="object-contain p-2"
                    />
                  )}
                </button>
                <p className="meta-text mt-2 truncate">{option.title}</p>
              </li>
            );
          })}
        </ul>
      </section>

      {/* 2 — the message */}
      <section>
        <h2 className="section-title mb-1">{t("step2")}</h2>
        <p className="meta-text mb-4">{t("messageHint")}</p>

        <label htmlFor="message" className="input-label">
          {t("messageLabel")}
        </label>
        <textarea
          id="message"
          required
          rows={5}
          maxLength={MAX_MESSAGE_LENGTH}
          value={form.message}
          onChange={(e) => set("message", e.target.value)}
          placeholder={t("messagePlaceholder")}
          className="input rounded-card"
        />
        <p className={`meta-text mt-1 ${left < 30 ? "text-notice-ink" : ""}`}>
          {t("charactersLeft", { count: left })}
        </p>

        <div className="mt-4">
          <label htmlFor="senderName" className="input-label">
            {t("senderLabel")}
          </label>
          <input
            id="senderName"
            type="text"
            maxLength={MAX_SENDER_LENGTH}
            value={form.senderName}
            onChange={(e) => set("senderName", e.target.value)}
            className="input"
          />
        </div>
      </section>

      {/* 3 — where it goes */}
      <section>
        <h2 className="section-title mb-4">{t("step3")}</h2>

        <div className="pill-group mb-5 flex-wrap">
          <button
            type="button"
            onClick={() => setSendToBuyer(false)}
            aria-pressed={!sendToBuyer}
            className={`pill ${!sendToBuyer ? "pill-active" : "pill-idle"}`}
          >
            {t("sendToRecipient")}
          </button>
          <button
            type="button"
            onClick={() => setSendToBuyer(true)}
            aria-pressed={sendToBuyer}
            className={`pill ${sendToBuyer ? "pill-active" : "pill-idle"}`}
          >
            {t("sendToMe")}
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="recipientName" className="input-label">
              {sendToBuyer ? t("yourName") : t("recipientName")}
            </label>
            <input
              id="recipientName"
              type="text"
              required
              value={form.recipientName}
              onChange={(e) => set("recipientName", e.target.value)}
              className="input"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="line1" className="input-label">{t("line1")}</label>
            <input id="line1" type="text" required value={form.line1}
              onChange={(e) => set("line1", e.target.value)} className="input" />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="line2" className="input-label">{t("line2")}</label>
            <input id="line2" type="text" value={form.line2}
              onChange={(e) => set("line2", e.target.value)} className="input" />
          </div>

          <div>
            <label htmlFor="city" className="input-label">{t("city")}</label>
            <input id="city" type="text" required value={form.city}
              onChange={(e) => set("city", e.target.value)} className="input" />
          </div>

          <div>
            <label htmlFor="postalCode" className="input-label">{t("postalCode")}</label>
            <input id="postalCode" type="text" required value={form.postalCode}
              onChange={(e) => set("postalCode", e.target.value)} className="input" />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="country" className="input-label">{t("country")}</label>
            <select id="country" required value={form.country}
              onChange={(e) => set("country", e.target.value)}
              className="input cursor-pointer">
              {CARD_COUNTRIES.map((code) => (
                <option key={code} value={code}>{code}</option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* 4 — the price, before anyone commits */}
      <section className="card card-pad">
        <h2 className="eyebrow mb-3">{t("summary")}</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="font-light text-ink-soft">{t("cardPrice")}</dt>
            <dd className="text-ink tabular-nums">{card?.price.toFixed(2)} EUR</dd>
          </div>
          <div className="flex justify-between">
            <dt className="font-light text-ink-soft">{t("serviceFee")}</dt>
            <dd className="text-ink tabular-nums">{settings.serviceFee.toFixed(2)} EUR</dd>
          </div>
          <div className="flex justify-between">
            <dt className="font-light text-ink-soft">{t("postage")}</dt>
            <dd className="text-ink tabular-nums">{postage.toFixed(2)} EUR</dd>
          </div>
          <div className="flex justify-between border-t border-line pt-2 text-base">
            <dt className="text-ink-soft">{t("total")}</dt>
            <dd className="font-display text-ink tabular-nums">{total.toFixed(2)} EUR</dd>
          </div>
        </dl>

        {/* Said before payment, which is what makes the exemption valid. */}
        <p className="meta-text mt-4 leading-relaxed">{t("noWithdrawal")}</p>

        <button type="submit" disabled={isSubmitting || !card}
          className="btn btn-primary btn-block mt-6">
          {isSubmitting ? t("processing") : t("submit")}
        </button>
      </section>
    </form>
  );
}
