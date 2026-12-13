"use client";

import { useEffect, useState } from "react";
import {
  DEFAULT_CARD_SETTINGS,
  type CardServiceSettings,
} from "@/lib/greeting-cards";

const FIELDS: { key: keyof CardServiceSettings; label: string; hint: string }[] =
  [
    {
      key: "serviceFee",
      label: "Hand-writing and handling",
      hint: "Your time, on top of the card's own price.",
    },
    {
      key: "postageBg",
      label: "Postage — Bulgaria",
      hint: "One card as a letter, not the parcel rates used for prints.",
    },
    {
      key: "postageEu",
      label: "Postage — rest of the EU",
      hint: "One card as a letter, anywhere else in the EU.",
    },
  ];

/** Pricing for the send-a-card service: card price + fee + postage. */
export default function CardServiceEditor() {
  const [settings, setSettings] = useState<CardServiceSettings>(
    DEFAULT_CARD_SETTINGS
  );
  const [usingDefaults, setUsingDefaults] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const response = await fetch("/api/settings/card-service");
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const data = await response.json();
        if (data.settings) setSettings(data.settings);
        setUsingDefaults(Boolean(data.usingDefaults));
      } catch (err) {
        console.error("Could not load card settings:", err);
      } finally {
        setIsLoading(false);
      }
    };

    load();
  }, []);

  const handleSave = async () => {
    setIsSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/settings/card-service", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to save");

      setSettings(data.settings);
      setUsingDefaults(false);
      setMessage("Card service pricing updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500" />
      </div>
    );
  }

  return (
    <div>
      <p className="text-sm text-gray-600 mb-4">
        What a buyer pays on the Send a card page: the card&apos;s own price,
        plus these. Enter 0 to make a part free.
      </p>

      {usingDefaults && (
        <div className="bg-amber-50 border border-amber-300 text-amber-800 px-4 py-3 rounded mb-4 text-sm">
          These are placeholder amounts and have never been saved. Set your real
          pricing before taking card orders.
        </div>
      )}

      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
          {error}
        </div>
      )}

      {message && (
        <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded mb-4">
          {message}
        </div>
      )}

      <div className="space-y-4">
        {FIELDS.map(({ key, label, hint }) => (
          <div key={key}>
            <label
              htmlFor={`card-${key}`}
              className="block text-sm font-medium text-gray-700"
            >
              {label}
            </label>
            <div className="mt-1 flex items-center gap-2">
              <input
                id={`card-${key}`}
                type="number"
                min="0"
                max="1000"
                step="0.01"
                value={settings[key]}
                onChange={(e) =>
                  setSettings({ ...settings, [key]: Number(e.target.value) })
                }
                className="w-32 rounded-md border border-gray-300 px-3 py-2"
              />
              <span className="text-sm text-gray-500">EUR</span>
            </div>
            <p className="text-xs text-gray-500 mt-1">{hint}</p>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={handleSave}
        disabled={isSaving}
        className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:bg-gray-400 mt-6"
      >
        {isSaving ? "Saving..." : "Update Card Service Pricing"}
      </button>
    </div>
  );
}
