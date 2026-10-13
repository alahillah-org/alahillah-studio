// SEO for one route (plan §22, §24): title and description per language, the canonical URL on the
// production host, reciprocal hreflang for the published languages plus x-default, Open Graph,
// the sitemap and robots.txt. Pure; every URL is absolute, built from the snapshot's host, because
// Next writes relative ones as they are (research note P1-10 Next.js, section 3).
import type { Snapshot } from "@alahillah/engine";
import type { Locale } from "@alahillah/i18n";
import type { Metadata, MetadataRoute } from "next";
import { alternatesOf, contentRoutes, hrefFor, publishedLocales, type Route } from "./routes.ts";

/** Open Graph locales: language_TERRITORY (UAE businesses). */
const OG_LOCALE: Record<Locale, string> = { en: "en_AE", ar: "ar_AE" };

/** `https://<canonical domain>`, or null for a site without one yet (a demo of a new site). */
export function siteOrigin(snapshot: Snapshot): string | null {
  const domain = snapshot.site.canonicalDomain;
  return domain === null ? null : `https://${domain}`;
}

export function absoluteUrl(origin: string, route: Pick<Route, "locale" | "path">): string {
  return `${origin}${hrefFor(route.locale, route.path)}`;
}

/**
 * hreflang links of a page: each published language that has it, plus x-default (the site's
 * default language, which `/` redirects to). Every page in the set lists the same set, so they
 * are reciprocal.
 */
export function languageAlternates(
  snapshot: Snapshot,
  route: Route,
  origin: string,
): Record<string, string> {
  if (route.kind === "not-found") return {};
  const languages: Record<string, string> = {};
  for (const alternate of alternatesOf(snapshot, route.key)) {
    languages[alternate.locale] = absoluteUrl(origin, alternate);
  }
  const fallback = languages[snapshot.site.defaultLocale];
  if (fallback !== undefined) languages["x-default"] = fallback;
  return languages;
}

export type PreviewImage = { src: string; width: number; height: number; alt: string };

export type PageText = { title: string; description: string };

/**
 * A page title with the business name (P1-19): appended once, unless the SEO title already names
 * the business (sites written before this rule, like "Al Ahillah · Mobile apps…", keep theirs).
 */
export function titleWithSiteName(title: string, siteName: string): string {
  if (siteName === "" || title.includes(siteName)) return title;
  return title === "" ? siteName : `${title} · ${siteName}`;
}

/** Title and description of a route; the not-found page's come from the UI catalog. */
export function pageText(snapshot: Snapshot, route: Route, notFound: { title: string }): PageText {
  const siteName = snapshot.locales[route.locale]?.profile.name ?? "";
  if (route.kind === "not-found")
    return { title: `${notFound.title} · ${siteName}`, description: "" };
  if (route.kind === "service") {
    return {
      title: `${route.service.name} · ${siteName}`,
      description: route.service.description ?? route.page.seo.description,
    };
  }
  return {
    title: titleWithSiteName(route.page.seo.title, siteName),
    description: route.page.seo.description,
  };
}

export function routeMetadata(input: {
  snapshot: Snapshot;
  route: Route;
  text: PageText;
  image: PreviewImage | null;
  releaseId: string | null;
}): Metadata {
  const { snapshot, route, text, image } = input;
  const origin = siteOrigin(snapshot);
  const description = text.description.trim();
  const stamp = input.releaseId ? { other: { release: input.releaseId } } : {};
  if (route.kind === "not-found") {
    // Served with status 404 by the router; never indexed, no canonical or alternates.
    return { title: text.title, robots: { index: false }, ...stamp };
  }
  const siteName = snapshot.locales[route.locale]?.profile.name ?? "";
  const languages = origin ? languageAlternates(snapshot, route, origin) : {};
  const url = origin ? absoluteUrl(origin, route) : null;
  const others = Object.keys(languages).filter(
    (key): key is Locale => key !== "x-default" && key !== route.locale,
  );
  return {
    ...(origin ? { metadataBase: new URL(origin) } : {}),
    title: text.title,
    ...(description ? { description } : {}),
    ...(url ? { alternates: { canonical: url, languages } } : {}),
    openGraph: {
      type: "website",
      siteName,
      title: text.title,
      ...(description ? { description } : {}),
      ...(url ? { url } : {}),
      locale: OG_LOCALE[route.locale],
      ...(others.length > 0 ? { alternateLocale: others.map((l) => OG_LOCALE[l]) } : {}),
      // A preview needs an absolute URL: without the production host there is none.
      ...(image && origin
        ? {
            images: [
              {
                url: `${origin}${image.src}`,
                width: image.width,
                height: image.height,
                alt: image.alt,
              },
            ],
          }
        : {}),
    },
    twitter: { card: image && origin ? "summary_large_image" : "summary" },
    ...stamp,
  };
}

/** sitemap.xml: every page and service page in every published language, with alternates. */
export function sitemapEntries(snapshot: Snapshot): MetadataRoute.Sitemap {
  const origin = siteOrigin(snapshot);
  if (origin === null) return [];
  return publishedLocales(snapshot).flatMap((locale) =>
    contentRoutes(snapshot, locale).map((route) => ({
      url: absoluteUrl(origin, route),
      alternates: { languages: languageAlternates(snapshot, route, origin) },
    })),
  );
}

/**
 * robots.txt. Demo builds allow crawling too: their pages carry `noindex` through the router's
 * header, which crawlers only see if robots.txt lets them fetch the page (plan §19.3).
 */
export function robotsFile(snapshot: Snapshot): MetadataRoute.Robots {
  const origin = siteOrigin(snapshot);
  return {
    rules: { userAgent: "*", allow: "/" },
    ...(origin ? { sitemap: `${origin}/sitemap.xml` } : {}),
  };
}
