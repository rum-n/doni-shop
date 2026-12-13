import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import MainLayout from "@/components/MainLayout";
import SendACardForm from "@/components/SendACardForm";
import { listArtworks } from "@/lib/artwork-lookup";
import { getCardSettings } from "@/lib/card-service-server";
import { CARD_CATEGORY } from "@/lib/greeting-cards";
import { pageMetadata } from "@/lib/metadata";

type Params = Promise<{ locale: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "SendACard" });

  return pageMetadata({
    locale,
    path: "/send-a-card",
    titleKey: t("title"),
    descriptionKey: "shop",
    override: t("intro"),
  });
}

export default async function SendACardPage({ params }: { params: Params }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "SendACard" });

  const [cards, settings] = await Promise.all([
    listArtworks({ category: CARD_CATEGORY, inStock: true }),
    getCardSettings(),
  ]);

  return (
    <MainLayout currentPath="/send-a-card">
      <div className="page-shell page-width-narrow">
        <header className="page-header">
          <h1 className="page-title">{t("title")}</h1>
          <p className="page-intro">{t("intro")}</p>
        </header>

        <SendACardForm cards={cards} settings={settings} />
      </div>
    </MainLayout>
  );
}
