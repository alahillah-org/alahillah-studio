// What the canvas sections receive besides their props (SectionContext): the company profile and
// menu from the design files, and the live catalog from Supabase (staff session), in the language
// being edited. Missing text in that language hides the item, as on the site (ADR-0007).
import type { PageFile, SiteFile } from "@alahillah/engine";
import { pickLocalized, type Locale } from "@alahillah/i18n";
import type { LocalizedPhoto, ServiceItem, SiteInfo } from "@alahillah/sections";

function href(locale: Locale, slug: string): string {
  return slug === "" ? `/${locale}/` : `/${locale}/${slug}/`;
}

function text(value: unknown, locale: Locale): string | undefined {
  return pickLocalized(value as Partial<Record<Locale, string>> | null, locale) ?? undefined;
}

/** The company profile and menu in one language, with `currentPageId` marked current. */
export function siteInfo(
  site: SiteFile,
  pages: readonly PageFile[],
  locale: Locale,
  currentPageId: string,
): SiteInfo {
  const listed = site.pages
    .map((id) => pages.find((page) => page.id === id))
    .filter((page): page is PageFile => page !== undefined);
  const inLocale = listed.filter((page) => page.slug[locale] !== undefined);
  const { profile } = site;
  const address = text(profile.location.address, locale);
  return {
    name: text(profile.name, locale) ?? "",
    ...(profile.phone ? { phone: profile.phone } : {}),
    ...(profile.whatsapp ? { whatsapp: profile.whatsapp } : {}),
    ...(profile.email ? { email: profile.email } : {}),
    ...(address ? { address } : {}),
    ...(profile.location.mapUrl ? { mapUrl: profile.location.mapUrl } : {}),
    hours: profile.hours,
    social: profile.social,
    nav: inLocale.flatMap((page) => {
      const label = text(page.nav, locale);
      return label
        ? [
            {
              label,
              href: href(locale, page.slug[locale] ?? ""),
              current: page.id === currentPageId,
            },
          ]
        : [];
    }),
    homeHref: href(locale, ""),
    pageHrefs: Object.fromEntries(
      inLocale.map((page) => [page.id, href(locale, page.slug[locale] ?? "")]),
    ),
  };
}

/** A catalog row as listServices returns it (the fields the canvas needs). */
export type CatalogRow = {
  id: string;
  name: unknown;
  short_desc: unknown;
  price_label: unknown;
  category_id: string | null;
  featured: boolean;
  visible: boolean;
  photo_id: string | null;
};

/** Visible services in one language, in catalog order; those without a name there are hidden. */
export function catalogServices(
  rows: readonly CatalogRow[],
  locale: Locale,
  photoAlt: (photoId: string) => unknown,
): ServiceItem[] {
  return rows.flatMap((row) => {
    const name = text(row.name, locale);
    if (!row.visible || !name) return [];
    const description = text(row.short_desc, locale);
    const priceLabel = text(row.price_label, locale);
    const alt = row.photo_id ? text(photoAlt(row.photo_id), locale) : undefined;
    const photo: LocalizedPhoto | undefined = row.photo_id
      ? { photoId: row.photo_id, ...(alt ? { alt } : {}) }
      : undefined;
    return [
      {
        id: row.id,
        name,
        category: row.category_id,
        featured: row.featured,
        ...(description ? { description } : {}),
        ...(priceLabel ? { priceLabel } : {}),
        ...(photo ? { photo } : {}),
      },
    ];
  });
}
