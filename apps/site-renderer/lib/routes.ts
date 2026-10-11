// Every URL a snapshot publishes, per locale (plan §18.2: pages, service pages × published
// languages). Pure functions over the snapshot, shared by the app, the image step and the export
// check, so they all agree on which files must exist.
//
// - Pages: `/<locale>/` and `/<locale>/<slug>/`.
// - Service pages: `/<locale>/services/<service slug>/`, one per service published in that locale,
//   rendered with the site's service template: the page holding a ServiceDetail section. The
//   template is never published at its own slug.
// - Not-found pages: `/<locale>/404/`, which the router serves with status 404.
//
// Everything goes through the one `[[...slug]]` route: a separate service route would fail the
// whole export for a locale without services (research note P1-10 Next.js, section 2).
import {
  snapshotLocales,
  type Snapshot,
  type SnapshotPage,
  type SnapshotService,
} from "@alahillah/engine";
import type { Locale } from "@alahillah/i18n";

export const SERVICES_SEGMENT = "services";
export const NOT_FOUND_SEGMENT = "404";

/** ASCII until Arabic slugs are tested end to end (P0-03); the engine already allows them. */
const ASCII_SLUG = /^(?:[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*)?$/;

type Base = {
  /** The same thing in every locale: alternates link routes with equal keys. */
  key: string;
  locale: Locale;
  /** URL path segments after the locale; [] for the home page. */
  path: string[];
};

export type PageRoute = Base & { kind: "page"; page: SnapshotPage };
export type ServiceRoute = Base & { kind: "service"; page: SnapshotPage; service: SnapshotService };
export type NotFoundRoute = Base & { kind: "not-found" };
export type Route = PageRoute | ServiceRoute | NotFoundRoute;
export type ContentRoute = PageRoute | ServiceRoute;

export function publishedLocales(snapshot: Snapshot): Locale[] {
  return snapshotLocales(snapshot);
}

/** A page that holds a ServiceDetail section is the template of the service pages. */
export function isServiceTemplate(page: SnapshotPage): boolean {
  return page.content.some((section) => section.type === "ServiceDetail");
}

function pathOf(slug: string): string[] {
  return slug === "" ? [] : slug.split("/");
}

export function serviceTemplate(snapshot: Snapshot, locale: Locale): SnapshotPage | null {
  return snapshot.locales[locale]?.pages.find(isServiceTemplate) ?? null;
}

/** Pages and service pages of one locale, in navigation then catalog order. */
export function contentRoutes(snapshot: Snapshot, locale: Locale): ContentRoute[] {
  const data = snapshot.locales[locale];
  if (!data) return [];
  const pages: ContentRoute[] = data.pages
    .filter((page) => !isServiceTemplate(page))
    .map((page) => ({
      kind: "page",
      key: `page:${page.id}`,
      locale,
      path: pathOf(page.slug),
      page,
    }));
  const template = serviceTemplate(snapshot, locale);
  const services: ContentRoute[] = template
    ? data.catalog.services.map((service) => ({
        kind: "service",
        key: `service:${service.id}`,
        locale,
        path: [SERVICES_SEGMENT, service.slug],
        page: template,
        service,
      }))
    : [];
  return [...pages, ...services];
}

/** Every route of one locale, the not-found page included. */
export function routesFor(snapshot: Snapshot, locale: Locale): Route[] {
  if (!snapshot.locales[locale]) return [];
  return [
    ...contentRoutes(snapshot, locale),
    { kind: "not-found", key: "not-found", locale, path: [NOT_FOUND_SEGMENT] },
  ];
}

/** Trailing slash on purpose: the export uses `trailingSlash: true` (`/en/about/index.html`). */
export function hrefFor(locale: Locale, path: readonly string[]): string {
  return path.length === 0 ? `/${locale}/` : `/${locale}/${path.join("/")}/`;
}

/** The file the export writes for a route. */
export function fileFor(route: Pick<Route, "locale" | "path">): string {
  return route.path.length === 0
    ? `${route.locale}/index.html`
    : `${route.locale}/${route.path.join("/")}/index.html`;
}

export function findRoute(
  snapshot: Snapshot,
  locale: Locale,
  path: readonly string[],
): Route | null {
  const key = path.join("/");
  return routesFor(snapshot, locale).find((route) => route.path.join("/") === key) ?? null;
}

/** The same page or service in each published locale that has it (for hreflang). */
export function alternatesOf(snapshot: Snapshot, key: string): Route[] {
  return publishedLocales(snapshot).flatMap((locale) =>
    routesFor(snapshot, locale).filter((route) => route.key === key),
  );
}

/** The site's home page in a locale. */
export function homeRoute(snapshot: Snapshot, locale: Locale): PageRoute | null {
  const home = contentRoutes(snapshot, locale).find(
    (route): route is PageRoute => route.kind === "page" && route.path.length === 0,
  );
  return home ?? null;
}

/**
 * What the renderer refuses to publish, beyond the snapshot schema. Each problem fails the build
 * with the page and locale named.
 */
export function routeProblems(snapshot: Snapshot): string[] {
  const problems: string[] = [];
  for (const locale of publishedLocales(snapshot)) {
    const data = snapshot.locales[locale];
    if (!data) continue;
    const templates = data.pages.filter(isServiceTemplate);
    if (templates.length > 1) {
      problems.push(
        `${locale}: one service template page allowed, found ${templates.map((p) => p.id).join(", ")}`,
      );
    }
    for (const page of data.pages) {
      const where = `pages/${page.id}.json: slug.${locale} "${page.slug}"`;
      if (!ASCII_SLUG.test(page.slug)) {
        problems.push(`${where}: only a-z, 0-9 and hyphens until non-ASCII slugs are supported`);
        continue;
      }
      const [first, ...rest] = pathOf(page.slug);
      if (first === NOT_FOUND_SEGMENT) problems.push(`${where}: "404" is reserved`);
      if (first === SERVICES_SEGMENT && rest.length > 0) {
        problems.push(`${where}: "services/…" is reserved for service pages`);
      }
      if (isServiceTemplate(page) && page.slug === "") {
        problems.push(`${where}: the home page can't be the service template`);
      }
    }
  }
  return problems;
}
