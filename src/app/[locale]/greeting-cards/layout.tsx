import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "CategoryPages" });

  return pageMetadata({
    locale,
    path: "/greeting-cards",
    titleKey: t("greetingCards.title"),
    descriptionKey: "shop",
    override: t("greetingCards.description"),
  });
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
