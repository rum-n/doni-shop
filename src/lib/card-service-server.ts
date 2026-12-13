import { db } from "@/lib/db";
import {
  DEFAULT_CARD_SETTINGS,
  readCardSettings,
  type CardServiceSettings,
} from "@/lib/greeting-cards";

export const CARD_SETTINGS_KEY = "cardService";

/**
 * Current card-service pricing, from the database.
 *
 * Read server-side wherever money is involved: an amount sent by the browser
 * could be edited.
 */
export async function getCardSettings(): Promise<CardServiceSettings> {
  try {
    const setting = await db.siteSettings.findUnique({
      where: { key: CARD_SETTINGS_KEY },
    });

    return setting ? readCardSettings(setting.value) : DEFAULT_CARD_SETTINGS;
  } catch (error) {
    console.error("Could not read card-service settings:", error);
    return DEFAULT_CARD_SETTINGS;
  }
}
