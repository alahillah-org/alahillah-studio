// What a snapshot publishes, per locale. Pure functions (no file access) so they are unit-tested.
// Rule (CLAUDE.md 3): missing text in a locale hides the item or page; never fall back to English.
import { LOCALES, pickLocalized, type Locale } from "@alahillah/i18n";
import type { Catalog, Page, Section, Snapshot } from "./snapshot-schema";

export type PublishedPage = {
  page: Page;
  /** URL path segments after the locale; [] for the home page. */
  path: string[];
  title: string;
  description: string;
  nav: string;
};

export type LocalizedImage = { src: string; width: number; height: number; alt: string };

export type LocalizedSection =
  | {
      type: "Hero";
      id: string;
      title: string;
      subtitle: string | null;
      image: LocalizedImage | null;
    }
  | { type: "TextBlock"; id: string; heading: string; body: string[] }
  | { type: "ImageText"; id: string; heading: string; body: string[]; image: LocalizedImage }
  | { type: "ServicesGrid"; id: string; heading: string; services: LocalizedService[] };

export type LocalizedService = { id: string; name: string };

export function siteName(snapshot: Snapshot, locale: Locale): string | null {
  return pickLocalized(snapshot.site.profile.name, locale);
}

/** A locale is published when it is ready (Arabic also reviewed, plan §18.3) and has a site name. */
export function isLocalePublished(snapshot: Snapshot, locale: Locale): boolean {
  const settings = snapshot.site.locales;
  const ready =
    locale === "ar"
      ? settings.ar.status === "ready" && settings.ar.reviewed
      : settings.en.status === "ready";
  return ready && siteName(snapshot, locale) !== null;
}

export function publishedPages(snapshot: Snapshot, locale: Locale): PublishedPage[] {
  if (!isLocalePublished(snapshot, locale)) return [];
  return snapshot.pages.flatMap((page) => {
    const slug = page.slug[locale];
    const title = page.seo[locale]?.title.trim();
    const description = page.seo[locale]?.description.trim();
    const nav = pickLocalized(page.nav, locale);
    if (slug === undefined || !title || !description || !nav) return [];
    return [{ page, path: slug === "" ? [] : slug.split("/"), title, description, nav }];
  });
}

/**
 * Locales to generate. A locale needs a published home page: Next.js fails a static export when
 * a generateStaticParams call returns nothing, and the router redirects `/` to a locale home.
 */
export function publishedLocales(snapshot: Snapshot): Locale[] {
  return LOCALES.filter((locale) =>
    publishedPages(snapshot, locale).some((p) => p.path.length === 0),
  );
}

export function findPage(
  snapshot: Snapshot,
  locale: Locale,
  path: readonly string[],
): PublishedPage | null {
  const key = path.join("/");
  return publishedPages(snapshot, locale).find((p) => p.path.join("/") === key) ?? null;
}

/** Trailing slash on purpose: the export uses `trailingSlash: true` (`/en/about/index.html`). */
export function pageHref(locale: Locale, path: readonly string[]): string {
  return path.length === 0 ? `/${locale}/` : `/${locale}/${path.join("/")}/`;
}

/** Link for the language switch: the same page in `target`, else that locale's home page. */
export function alternateHref(snapshot: Snapshot, page: Page | null, target: Locale) {
  if (!publishedLocales(snapshot).includes(target)) return null;
  const same = page ? publishedPages(snapshot, target).find((p) => p.page.id === page.id) : null;
  return pageHref(target, same ? same.path : []);
}

function localizeImage(
  image: Extract<Section, { type: "ImageText" }>["props"]["image"] | undefined,
  locale: Locale,
): LocalizedImage | null {
  if (!image) return null;
  const alt = pickLocalized(image.alt, locale);
  if (!alt) return null;
  return { src: image.src, width: image.width, height: image.height, alt };
}

/** Paragraphs are separated by a blank line in the snapshot text. */
function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * The catalog's services in one locale, in sort order. A service without a name in that locale
 * is hidden there (plan §16), never shown in the other language.
 */
export function localizeServices(catalog: Catalog | undefined, locale: Locale): LocalizedService[] {
  return [...(catalog?.services ?? [])]
    .sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id))
    .flatMap((service) => {
      const name = pickLocalized(service.name, locale);
      return name ? [{ id: service.id, name }] : [];
    });
}

/** Resolves the page's sections for one locale, dropping any whose required text is missing. */
export function localizeSections(
  page: Page,
  locale: Locale,
  catalog?: Catalog,
): LocalizedSection[] {
  return page.puck.content.flatMap((section): LocalizedSection[] => {
    const { props } = section;
    switch (section.type) {
      case "Hero": {
        const title = pickLocalized(section.props.title, locale);
        if (!title) return [];
        return [
          {
            type: "Hero",
            id: props.id,
            title,
            subtitle: pickLocalized(section.props.subtitle, locale),
            image: localizeImage(section.props.image, locale),
          },
        ];
      }
      case "TextBlock": {
        const heading = pickLocalized(section.props.heading, locale);
        const body = pickLocalized(section.props.body, locale);
        if (!heading || !body) return [];
        return [{ type: "TextBlock", id: props.id, heading, body: paragraphs(body) }];
      }
      case "ImageText": {
        const heading = pickLocalized(section.props.heading, locale);
        const body = pickLocalized(section.props.body, locale);
        const image = localizeImage(section.props.image, locale);
        if (!heading || !body || !image) return [];
        return [{ type: "ImageText", id: props.id, heading, body: paragraphs(body), image }];
      }
      case "ServicesGrid": {
        const heading = pickLocalized(section.props.heading, locale);
        const services = localizeServices(catalog, locale);
        // An empty grid says nothing: hide it until the locale has at least one service.
        if (!heading || services.length === 0) return [];
        return [{ type: "ServicesGrid", id: props.id, heading, services }];
      }
    }
  });
}
