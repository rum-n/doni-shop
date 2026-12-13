/**
 * The shop's product categories.
 *
 * One list, because a category used to mean editing six places: the sidebar,
 * the sitemap, two admin selects, the artwork page's back-link and the page
 * itself. Anything that enumerates categories derives from here.
 *
 * `slug` is both the stored `Artwork.category` and the route. `messageKey`
 * indexes `Navigation.<key>` and `CategoryPages.<key>.{title,description}`.
 */
export interface Category {
  slug: string;
  messageKey: string;
  /** Shown in the admin, which is English-only. */
  adminLabel: string;
}

export const CATEGORIES: Category[] = [
  { slug: "prints", messageKey: "prints", adminLabel: "Prints" },
  {
    slug: "linocut-stamps",
    messageKey: "linocutStamps",
    adminLabel: "Linocut Stamps",
  },
  { slug: "accessories", messageKey: "accessories", adminLabel: "Accessories" },
  {
    slug: "greeting-cards",
    messageKey: "greetingCards",
    adminLabel: "Greeting Cards",
  },
];

export const DEFAULT_CATEGORY = CATEGORIES[0].slug;

export function findCategory(slug: string | null | undefined) {
  return CATEGORIES.find((c) => c.slug === slug);
}

/** The `Navigation` message key for a category, falling back to the default. */
export function categoryMessageKey(slug: string | null | undefined): string {
  return (findCategory(slug) ?? CATEGORIES[0]).messageKey;
}
