// What a section receives besides its props (SectionContext, @alahillah/sections), for one route
// of the snapshot. Pure: the page passes in the snapshot, the image manifest and the build config.
import type { Snapshot, SnapshotService } from "@alahillah/engine";
import { directionOf, type Locale } from "@alahillah/i18n";
import common from "@alahillah/i18n/messages/en/common.json";
import {
  labelsFor,
  type FormsConfig,
  type LanguageLink,
  type SectionContext,
  type ServiceItem,
  type SiteInfo,
} from "@alahillah/sections";
import { imageResolver, type ImageManifest } from "./images/manifest.ts";
import {
  alternatesOf,
  contentRoutes,
  hrefFor,
  homeRoute,
  publishedLocales,
  serviceTemplate,
  SERVICES_SEGMENT,
  type PageRoute,
  type Route,
} from "./routes.ts";

/** Each language's name in itself: common.language, identical in every catalog (catalogs.test.ts). */
const LANGUAGE_NAMES: Record<Locale, string> = common.language;

function serviceItem(service: SnapshotService, href: string | null): ServiceItem {
  return {
    id: service.id,
    name: service.name,
    ...(service.description === undefined ? {} : { description: service.description }),
    ...(service.priceLabel === undefined ? {} : { priceLabel: service.priceLabel }),
    category: service.category,
    featured: service.featured,
    ...(service.photo === undefined
      ? {}
      : {
          photo: {
            photoId: service.photo.photoId,
            alt: service.photo.alt ?? "",
            focal: service.photo.focal,
          },
        }),
    ...(href === null ? {} : { href }),
  };
}

/** The same page in each other published language (that language's home page if it lacks it). */
export function languageLinks(snapshot: Snapshot, route: Route): LanguageLink[] {
  const alternates = route.kind === "not-found" ? [] : alternatesOf(snapshot, route.key);
  return publishedLocales(snapshot)
    .filter((locale) => locale !== route.locale)
    .map((locale) => {
      const same = alternates.find((alternate) => alternate.locale === locale);
      return {
        locale,
        href: hrefFor(locale, same ? same.path : []),
        label: LANGUAGE_NAMES[locale],
      };
    });
}

export function siteInfo(snapshot: Snapshot, route: Route): SiteInfo {
  const { locale } = route;
  const data = snapshot.locales[locale];
  if (!data) throw new Error(`locale ${locale} is not published`);
  const { profile } = data;
  const pages = contentRoutes(snapshot, locale).filter(
    (candidate): candidate is PageRoute => candidate.kind === "page",
  );
  return {
    name: profile.name,
    ...(profile.phone === undefined ? {} : { phone: profile.phone }),
    ...(profile.whatsapp === undefined ? {} : { whatsapp: profile.whatsapp }),
    ...(profile.email === undefined ? {} : { email: profile.email }),
    ...(profile.location.address === undefined ? {} : { address: profile.location.address }),
    ...(profile.location.mapUrl === undefined ? {} : { mapUrl: profile.location.mapUrl }),
    hours: profile.hours,
    social: profile.social,
    nav: pages
      .filter((page) => page.page.nav !== null)
      .map((page) => ({
        label: page.page.nav ?? "",
        href: hrefFor(locale, page.path),
        current: route.kind === "page" && route.key === page.key,
      })),
    homeHref: hrefFor(locale, homeRoute(snapshot, locale)?.path ?? []),
    pageHrefs: Object.fromEntries(pages.map((page) => [page.page.id, hrefFor(locale, page.path)])),
    languages: languageLinks(snapshot, route),
  };
}

export function sectionContext(input: {
  snapshot: Snapshot;
  route: Route;
  images: ImageManifest;
  forms: FormsConfig | undefined;
  year: number;
}): SectionContext {
  const { snapshot, route } = input;
  const { locale } = route;
  const hasPages = serviceTemplate(snapshot, locale) !== null;
  const services = (snapshot.locales[locale]?.catalog.services ?? []).map((service) =>
    serviceItem(service, hasPages ? hrefFor(locale, [SERVICES_SEGMENT, service.slug]) : null),
  );
  const site = siteInfo(snapshot, route);
  // The footer leaves room only when a button will actually show (the profile has that contact).
  const mode = snapshot.site.floatingContact;
  const floating =
    mode !== undefined &&
    ((mode !== "call" && Boolean(site.whatsapp)) || (mode !== "whatsapp" && Boolean(site.phone)));
  return {
    locale,
    dir: directionOf(locale),
    site,
    services,
    currentService:
      route.kind === "service"
        ? services.find((service) => service.id === route.service.id)
        : undefined,
    resolveImage: imageResolver(input.images),
    labels: labelsFor(locale),
    year: input.year,
    forms: input.forms,
    ...(floating ? { floatingContact: true } : {}),
  };
}
