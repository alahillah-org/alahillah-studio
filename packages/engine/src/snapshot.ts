// Snapshot builder (plan §13.2, §18.2): resolves a loaded site and its catalog into one frozen
// JSON document that the site renderer builds from. Pure: no I/O, no clock, no randomness. The
// same inputs always serialize to the same bytes (canonical key order, catalog sorted).
//
// Locales: English publishes when ready; Arabic when ready **and** reviewed (plan §22). Text is
// resolved per locale and never falls back to the other language (ADR-0007):
//   - text present in this locale → the string;
//   - text missing in both locales → the property is left out (an optional prop);
//   - text present only in the other locale → the nearest list item is dropped (a section, a
//     slot child, a gallery image...), or the page when it is not inside a list.
import { LOCALES, type Locale } from "@alahillah/i18n";
import { MODULE_KEYS, MODULES } from "@alahillah/modules";
import { z } from "zod";
import { canonicalJson } from "./canonical-json.ts";
import type { CatalogInput, FloatingContactMode, PageFile, SiteFile } from "./schemas.ts";
import { slug } from "./text.ts";
import { themeToCssVariables } from "./theme.ts";
import type { SectionRegistry } from "./upgrades.ts";

// 3 (P1-10): services carry their URL slug, description, price label and photo.
export const SNAPSHOT_VERSION = 3;

export type SnapshotSection = {
  type: string;
  props: Record<string, unknown>;
  /** Catalog sections only: the service ids their selection rule resolves to, in order. */
  catalog?: { services: string[] };
};

export type SnapshotPage = {
  id: string;
  slug: string;
  /** Null when the page has no navigation label (it stays reachable by its slug). */
  nav: string | null;
  seo: { title: string; description: string };
  root: Record<string, unknown>;
  content: SnapshotSection[];
};

/** A photo reference with its alt text in one locale (absent: decorative). */
export type SnapshotPhoto = { photoId: string; alt?: string; focal: { x: number; y: number } };

export type SnapshotService = {
  id: string;
  /** The service page's URL segment: the service id until services get slugs (P1-08 follow-up). */
  slug: string;
  name: string;
  description?: string;
  priceLabel?: string;
  photo?: SnapshotPhoto;
  category: string | null;
  featured: boolean;
  sort: number;
};

/** The company profile in one locale: the site name and address resolved to that locale's text. */
export type SnapshotProfile = Omit<SiteFile["profile"], "name" | "location"> & {
  name: string;
  location: { address?: string; mapUrl?: string };
};

export type SnapshotLocale = {
  profile: SnapshotProfile;
  pages: SnapshotPage[];
  catalog: { services: SnapshotService[] };
};

export type Snapshot = {
  snapshotVersion: typeof SNAPSHOT_VERSION;
  engineVersion: string;
  site: {
    slug: string;
    defaultLocale: Locale;
    canonicalDomain: string | null;
    modules: string[];
    theme: SiteFile["theme"] & { cssVariables: Record<string, string> };
    /** The floating contact button, when the site turns it on (P1-19). */
    floatingContact?: FloatingContactMode;
  };
  /** Every `type@_v` rendered in any locale, sorted. */
  sections: string[];
  /** Published locales only. */
  locales: Partial<Record<Locale, SnapshotLocale>>;
};

export type BuildSnapshotInput = {
  site: SiteFile;
  pages: readonly PageFile[];
  catalog: CatalogInput;
  engineVersion: string;
  sectionRegistry: SectionRegistry;
};

/** Thrown when the inputs cannot produce a publishable snapshot. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SnapshotError";
  }
}

const DROP = Symbol("drop");
const ABSENT = Symbol("absent");
type Resolved = unknown;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Any object with an `en` or `ar` key is bilingual text. This fails closed: a value that is not a
 * string counts as missing, and other keys beside `en`/`ar` are an error, so text in one language
 * can never be copied through into the other's output.
 */
function isLocalized(value: Record<string, unknown>): boolean {
  return LOCALES.some((locale) => Object.hasOwn(value, locale));
}

function hasText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/**
 * Resolves bilingual text in any JSON value for one locale (rules at the top of the file). An
 * empty object `{}` is not text and is kept; section schemas (P1-06) decide whether it is valid.
 */
function resolveText(value: unknown, locale: Locale, path: string): Resolved {
  if (Array.isArray(value)) {
    return value
      .map((item, index) => resolveText(item, locale, `${path}.${index}`))
      .filter((item) => item !== DROP && item !== ABSENT);
  }
  if (!isRecord(value)) return value;
  if (isLocalized(value)) {
    const extra = Object.keys(value).filter((key) => !(LOCALES as readonly string[]).includes(key));
    if (extra.length > 0) {
      throw new SnapshotError(`${path}: bilingual text has other keys (${extra.join(", ")})`);
    }
    if (hasText(value[locale])) return value[locale];
    return LOCALES.some((other) => hasText(value[other])) ? DROP : ABSENT;
  }
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    const resolved = resolveText(child, locale, `${path}.${key}`);
    if (resolved === DROP) return DROP;
    if (resolved !== ABSENT) out[key] = resolved;
  }
  return out;
}

export type ResolvedText =
  | { kind: "value"; value: unknown }
  | { kind: "dropped" } // text exists only in the other language: hide the item
  | { kind: "absent" }; // text missing in both languages: leave the property out

/** Public form of the resolver: the result says whether the value was kept, dropped or absent. */
export function resolveLocalized(value: unknown, locale: Locale, path = "(value)"): ResolvedText {
  const resolved = resolveText(value, locale, path);
  if (resolved === DROP) return { kind: "dropped" };
  if (resolved === ABSENT) return { kind: "absent" };
  return { kind: "value", value: resolved };
}

/**
 * Problems with bilingual text in a design value (extra keys beside en/ar), so the loader and the
 * hook report them instead of the publish build.
 */
export function checkLocalizedText(value: unknown, path: string): string[] {
  try {
    for (const locale of LOCALES) resolveText(value, locale, path);
    return [];
  } catch (error) {
    if (error instanceof SnapshotError) return [error.message];
    throw error;
  }
}

export function publishedLocales(locales: SiteFile["locales"]): Locale[] {
  return LOCALES.filter((locale) =>
    locale === "ar"
      ? locales.ar.status === "ready" && locales.ar.reviewed
      : locales[locale].status === "ready",
  );
}

/** Selection rules a catalog section stores instead of rows (plan §13.1). */
export const catalogSource = z.union([
  z.literal("all"),
  z.literal("featured"),
  z.strictObject({ category: slug }),
]);
export type CatalogSource = z.infer<typeof catalogSource>;

/** Whether a catalog item matches a selection rule (shared with the section components). */
export function matchesCatalogSource(
  rule: CatalogSource,
  item: { featured: boolean; category: string | null },
): boolean {
  return rule === "all"
    ? true
    : rule === "featured"
      ? item.featured
      : item.category === rule.category;
}

const CATALOG_SECTIONS: ReadonlySet<string> = new Set(MODULES.services.sections);

function selectServices(source: unknown, services: readonly SnapshotService[], where: string) {
  const parsed = catalogSource.safeParse(source);
  if (!parsed.success) {
    throw new SnapshotError(`${where}: source must be "all", "featured" or { category }`);
  }
  const rule = parsed.data;
  return services
    .filter((service) => matchesCatalogSource(rule, service))
    .map((service) => service.id);
}

export type LocalizedSection = { type: string; props: Record<string, unknown> };

/**
 * One section's props in one locale. Text in the other language only hides the element when the
 * registry lists that prop as optional text; otherwise it hides the whole section (null). Slot
 * children are localized the same way, each on its own. Shared by the snapshot builder, the studio
 * gallery and the editor canvas, so they all hide the same things.
 */
export function localizeSection(
  section: unknown,
  locale: Locale,
  registry: SectionRegistry,
  path = "(section)",
): LocalizedSection | null {
  if (!isRecord(section) || typeof section["type"] !== "string" || !isRecord(section["props"])) {
    throw new SnapshotError(`${path}: not a section`);
  }
  const type = section["type"];
  const optional = new Set(registry.optionalText(type));
  const slots = new Set(registry.slots(type));
  const props: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(section["props"])) {
    if (slots.has(key) && Array.isArray(value)) {
      props[key] = localizeSections(value, locale, registry, `${path}.${key}`);
      continue;
    }
    const resolved = resolveText(value, locale, `${path}.${key}`);
    if (resolved === DROP) {
      if (optional.has(key)) continue;
      return null;
    }
    if (resolved !== ABSENT) props[key] = resolved;
  }
  return { type, props };
}

/** A list of sections in one locale, without the ones hidden there. */
export function localizeSections(
  content: readonly unknown[],
  locale: Locale,
  registry: SectionRegistry,
  path = "(content)",
): LocalizedSection[] {
  return content
    .map((section, index) => localizeSection(section, locale, registry, `${path}.${index}`))
    .filter((section): section is LocalizedSection => section !== null);
}

/** Resolves a list of sections, recording `type@_v` and resolving catalog selections. */
function resolveSections(
  content: readonly unknown[],
  registry: SectionRegistry,
  services: readonly SnapshotService[],
  manifest: Set<string>,
  where: string,
): SnapshotSection[] {
  const out: SnapshotSection[] = [];
  for (const raw of content) {
    if (!isRecord(raw) || typeof raw["type"] !== "string" || !isRecord(raw["props"])) {
      throw new SnapshotError(`${where}: not a section`);
    }
    const type = raw["type"];
    const version = raw["props"]["_v"];
    const current = registry.current(type);
    if (current !== undefined && version !== current) {
      throw new SnapshotError(
        `${where}: ${type} is at _v ${String(version)}, expected ${current} (load the site first)`,
      );
    }
    let props = raw["props"];
    for (const slotName of registry.slots(type)) {
      const nested = props[slotName];
      if (Array.isArray(nested)) {
        props = {
          ...props,
          [slotName]: resolveSections(nested, registry, services, manifest, where),
        };
      }
    }
    const section: SnapshotSection = { type, props };
    if (CATALOG_SECTIONS.has(type) && "source" in props) {
      section.catalog = {
        services: selectServices(props["source"], services, `${where}: ${String(props["id"])}`),
      };
    }
    manifest.add(`${type}@${String(version)}`);
    out.push(section);
  }
  return out;
}

/** Optional text of a catalog item: missing in this locale hides only that element. */
function optionalCatalogText(value: unknown, locale: Locale, path: string): string | undefined {
  if (value === null || value === undefined) return undefined;
  const resolved = resolveText(value, locale, path);
  return typeof resolved === "string" ? resolved : undefined;
}

/**
 * A service photo in one locale. Alt text empty in both languages means a decorative photo; alt
 * text only in the other language hides the photo here (never shown with the other language's).
 */
function resolveServicePhoto(
  photo: CatalogInput["services"][number]["photo"],
  locale: Locale,
  path: string,
): SnapshotPhoto | undefined {
  if (!photo) return undefined;
  const alt = photo.alt === null ? ABSENT : resolveText(photo.alt, locale, `${path}.alt`);
  if (alt === DROP) return undefined;
  return {
    photoId: photo.id,
    focal: { x: photo.focal.x, y: photo.focal.y },
    ...(typeof alt === "string" ? { alt } : {}),
  };
}

function resolveCatalog(catalog: CatalogInput, locale: Locale): SnapshotService[] {
  const services: SnapshotService[] = [];
  for (const service of catalog.services) {
    const path = `catalog.services.${service.id}`;
    const name = resolveText(service.name, locale, `${path}.name`);
    if (typeof name !== "string") continue; // missing in this locale: not shown
    const description = optionalCatalogText(service.description, locale, `${path}.description`);
    const priceLabel = optionalCatalogText(service.priceLabel, locale, `${path}.priceLabel`);
    const photo = resolveServicePhoto(service.photo, locale, `${path}.photo`);
    services.push({
      id: service.id,
      slug: service.id,
      name,
      ...(description === undefined ? {} : { description }),
      ...(priceLabel === undefined ? {} : { priceLabel }),
      ...(photo === undefined ? {} : { photo }),
      category: service.category,
      featured: service.featured,
      sort: service.sort,
    });
  }
  // Ties on `sort` are broken by id so the order never depends on the input order.
  return services.sort((a, b) => a.sort - b.sort || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

function resolvePage(
  page: PageFile,
  locale: Locale,
  registry: SectionRegistry,
  services: readonly SnapshotService[],
  manifest: Set<string>,
): SnapshotPage | null {
  const pageSlug = page.slug[locale];
  const seo = page.seo[locale];
  // A page needs its slug and an SEO title in this locale (a blank title would ship an empty
  // <title>); the description may be empty.
  if (pageSlug === undefined || seo === undefined || !hasText(seo.title)) return null;
  const file = `pages/${page.id}.json`;
  const nav = resolveText(page.nav, locale, `${file}: nav`);
  if (nav === DROP) return null;
  if (page.puck.zones !== undefined && Object.keys(page.puck.zones).length > 0) {
    throw new SnapshotError(`pages/${page.id}.json: legacy zones left after migrate()`);
  }
  const root = resolveText(page.puck.root, locale, `${file}: puck.root`);
  if (!isRecord(root)) return null;
  const content = localizeSections(page.puck.content, locale, registry, `${file}: puck.content`);
  return {
    id: page.id,
    slug: pageSlug,
    nav: typeof nav === "string" ? nav : null,
    seo,
    root,
    content: resolveSections(content, registry, services, manifest, file),
  };
}

function resolveProfile(profile: SiteFile["profile"], locale: Locale): SnapshotProfile | null {
  const name = resolveText(profile.name, locale, "site.json: profile.name");
  if (typeof name !== "string") return null;
  // An address missing in this locale is left out; it never hides the whole site.
  const { address, ...location } = profile.location;
  const resolvedAddress =
    address === undefined
      ? ABSENT
      : resolveText(address, locale, "site.json: profile.location.address");
  return {
    ...profile,
    name,
    location:
      typeof resolvedAddress === "string" ? { ...location, address: resolvedAddress } : location,
  };
}

/**
 * Resolves a site into its snapshot. Pages keep the site's order. A locale marked ready (and, for
 * Arabic, reviewed) must have the site name and a home page: otherwise this throws rather than
 * silently publishing the site without that language.
 */
export function buildSnapshot(input: BuildSnapshotInput): Snapshot {
  const { site, pages, catalog, engineVersion, sectionRegistry } = input;
  if (engineVersion.trim() === "") throw new SnapshotError("engineVersion is required");
  const byId = new Map(pages.map((page) => [page.id, page]));
  const ordered = site.pages.map((id) => {
    const page = byId.get(id);
    if (!page) throw new SnapshotError(`site.json lists page "${id}" but it was not given`);
    return page;
  });

  const serviceIds = new Set(catalog.services.map((service) => service.id));
  if (serviceIds.size !== catalog.services.length) {
    throw new SnapshotError("catalog: service ids must be unique");
  }

  const manifest = new Set<string>();
  const locales: Partial<Record<Locale, SnapshotLocale>> = {};
  for (const locale of publishedLocales(site.locales)) {
    const profile = resolveProfile(site.profile, locale);
    if (!profile) {
      throw new SnapshotError(`${site.slug}: locale "${locale}" is published but has no site name`);
    }
    const services = resolveCatalog(catalog, locale);
    const resolved = ordered
      .map((page) => resolvePage(page, locale, sectionRegistry, services, manifest))
      .filter((page): page is SnapshotPage => page !== null);
    const slugs = new Set<string>();
    for (const page of resolved) {
      if (slugs.has(page.slug)) {
        throw new SnapshotError(
          `pages/${page.id}.json: slug.${locale} "${page.slug}" is used twice`,
        );
      }
      slugs.add(page.slug);
    }
    if (!slugs.has("")) {
      throw new SnapshotError(`${site.slug}: locale "${locale}" is published but has no home page`);
    }
    locales[locale] = { profile, pages: resolved, catalog: { services } };
  }

  const published = LOCALES.filter((locale) => locales[locale] !== undefined);
  const first = published[0];
  if (first === undefined) {
    throw new SnapshotError(`${site.slug}: no locale is published (ready, and Arabic reviewed)`);
  }
  return {
    snapshotVersion: SNAPSHOT_VERSION,
    engineVersion,
    site: {
      slug: site.slug,
      defaultLocale: published.includes(site.locales.default) ? site.locales.default : first,
      canonicalDomain: site.domains.canonical,
      // Enabled modules plus the always-on ones (Business Display), sorted.
      modules: MODULE_KEYS.filter(
        (key) => MODULES[key].alwaysOn === true || site.modules[key]?.enabled === true,
      ).sort(),
      theme: { ...site.theme, cssVariables: themeToCssVariables(site.theme.values) },
      // Only when set, so snapshots of sites without the button keep their bytes (P1-19).
      ...(site.floatingContact ? { floatingContact: site.floatingContact } : {}),
    },
    sections: [...manifest].sort(),
    locales,
  };
}

/** The snapshot's bytes: canonical key order, two-space indent, trailing newline. */
export function serializeSnapshot(snapshot: Snapshot): string {
  return canonicalJson(snapshot);
}
