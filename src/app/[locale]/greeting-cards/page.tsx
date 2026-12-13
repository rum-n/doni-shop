import { getTranslations } from "next-intl/server";
import MainLayout from "@/components/MainLayout";
import CategoryGallery from "@/components/CategoryGallery";
import { listArtworks } from "@/lib/artwork-lookup";

type Params = Promise<{ locale: string }>;

export default async function Page({ params }: { params: Params }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "CategoryPages" });

  const artworks = await listArtworks({
    category: "greeting-cards",
    inStock: true,
  });

  return (
    <MainLayout currentPath="/greeting-cards">
      <CategoryGallery
        artworks={artworks}
        locale={locale}
        title={t("greetingCards.title")}
        description={t("greetingCards.description")}
      />
    </MainLayout>
  );
}
