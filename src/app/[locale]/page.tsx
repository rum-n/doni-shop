import Link from "next/link";
import Image from "next/image";
import ReactMarkdown from "react-markdown";
import { getTranslations } from "next-intl/server";
import MainLayout from "@/components/MainLayout";
import VideoBackground from "@/components/VideoBackground";
import { db } from "@/lib/db";
import { listHomepageArtworks } from "@/lib/artwork-lookup";
import { pickLocale, readLocalizedText } from "@/lib/localized-setting";

type Params = Promise<{ locale: string }>;

async function getHomepage(locale: string) {
  try {
    const [hero, content] = await Promise.all([
      db.siteSettings.findUnique({ where: { key: "heroImage" } }),
      db.siteSettings.findUnique({ where: { key: "homepageContent" } }),
    ]);

    const value = hero?.value;
    const imageUrl =
      typeof value === "string"
        ? value
        : value && typeof value === "object" && "url" in value
        ? ((value as { url?: unknown }).url as string | undefined) ?? null
        : null;

    return {
      heroImage: imageUrl,
      body: content ? pickLocale(readLocalizedText(content.value), locale) : "",
    };
  } catch (error) {
    console.error("Could not read the homepage settings:", error);
    return { heroImage: null, body: "" };
  }
}

export default async function Home({ params }: { params: Params }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "HomePage" });

  const [{ heroImage, body }, artworks] = await Promise.all([
    getHomepage(locale),
    listHomepageArtworks(6),
  ]);

  return (
    <MainLayout currentPath="/">
      {/* Full viewport, scoped to this section so the page scrolls past it.
          `-mt-20` cancels MainLayout's header padding; `isolate` keeps the
          video's z-index inside the section so the header stays above it. */}
      <section className="relative isolate -mt-20 flex min-h-screen items-center justify-center overflow-hidden supports-[min-height:100dvh]:min-h-[100dvh]">
        <VideoBackground
          fallbackImage={heroImage || undefined}
          overlayOpacity={0.6}
        />

        <div className="page-shell page-width relative z-10 pt-20 text-center">
          {body && (
            <div className="rich-text rich-text-invert mx-auto mb-10 max-w-2xl text-lg lg:text-xl">
              <ReactMarkdown>{body}</ReactMarkdown>
            </div>
          )}

          {/* Mobile only: below `lg` the sidebar collapses to a hamburger, so
              without these the homepage was a video and a menu button with no
              visible way into the shop. From `lg` up the floating sidebar
              already lists these, so showing them here would duplicate it. */}
          <div className="flex flex-col items-center justify-center gap-4 sm:flex-row lg:hidden">
            <Link
              href="/prints"
              className="btn w-full bg-surface text-ink hover:bg-surface-sunken sm:w-auto"
            >
              {t("buttons.prints")}
            </Link>
            <Link
              href="/linocut-stamps"
              className="btn w-full border border-white/70 text-white hover:bg-white/10 sm:w-auto"
            >
              {t("buttons.linocutStamps")}
            </Link>
          </div>
        </div>
      </section>

      {artworks.length > 0 && (
        <section className="page-shell page-width">
          <h2 className="section-title mb-8 text-center lg:mb-10">
            {t("firstSectionTitle")}
          </h2>

          <ul className="grid grid-cols-2 gap-5 lg:grid-cols-3 lg:gap-8">
            {artworks.map((artwork) => (
              <li key={artwork.id}>
                <Link
                  href={`/artwork/${artwork.slug}`}
                  className="card card-interactive group flex h-full flex-col overflow-hidden"
                >
                  {/* contain, not cover: never crop an artwork */}
                  <div className="media-frame h-48 rounded-b-none p-2 sm:h-64 lg:h-72 lg:p-3">
                    {artwork.images?.[0] ? (
                      <Image
                        src={artwork.images[0].url}
                        alt={artwork.images[0].alt || artwork.title}
                        fill
                        sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 33vw"
                        className="object-contain"
                      />
                    ) : null}
                  </div>

                  <div className="card-pad flex flex-1 flex-col">
                    <h3 className="mb-1 truncate font-display text-base font-normal tracking-wide text-ink lg:text-lg">
                      {artwork.title}
                    </h3>
                    <p className="meta-text mb-3">
                      {artwork.medium}, {artwork.year}
                    </p>
                    <p className="mt-auto font-light text-ink-soft">
                      {artwork.price} EUR
                    </p>
                    <span className="mt-3 text-sm font-light text-ink-muted underline decoration-line-strong underline-offset-4 transition-colors group-hover:text-ink group-hover:decoration-accent">
                      {t("featuredArtworkCard.button")}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </MainLayout>
  );
}
