import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/require-admin";
import { db } from "@/lib/db";
import { parseCardSettings } from "@/lib/greeting-cards";
import { CARD_SETTINGS_KEY, getCardSettings } from "@/lib/card-service-server";

/** Public: the send-a-card page shows the price before anyone commits. */
export async function GET() {
  try {
    const setting = await db.siteSettings.findUnique({
      where: { key: CARD_SETTINGS_KEY },
    });

    return NextResponse.json({
      settings: await getCardSettings(),
      usingDefaults: !setting,
    });
  } catch (error) {
    console.error("Error fetching card-service settings:", error);
    return NextResponse.json(
      { message: "An error occurred while fetching card settings" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const denied = await requireAdmin();
    if (denied) return denied;

    const body = await request.json();
    const settings = parseCardSettings(body?.settings ?? body);

    if (!settings) {
      return NextResponse.json(
        {
          message:
            "Each amount must be a number between 0 and 1000 EUR. Use 0 to make that part free.",
        },
        { status: 400 }
      );
    }

    await db.siteSettings.upsert({
      where: { key: CARD_SETTINGS_KEY },
      update: { value: settings as unknown as Prisma.InputJsonObject },
      create: {
        key: CARD_SETTINGS_KEY,
        value: settings as unknown as Prisma.InputJsonObject,
      },
    });

    return NextResponse.json({ message: "Card settings updated", settings });
  } catch (error) {
    console.error("Error updating card-service settings:", error);
    return NextResponse.json(
      { message: "An error occurred while updating card settings" },
      { status: 500 }
    );
  }
}
