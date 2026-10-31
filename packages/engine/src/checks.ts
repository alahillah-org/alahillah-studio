// The studio's Checks panel (plan §15.1, P1-09): what is missing or broken in a site's design, before
// it is saved as ready or published. Pure. Section knowledge (module requirements, which section
// types are pinned first and last) comes in as input: the engine never imports the section library.
//
// Blocking: the site would build wrongly or a page would disappear (a duplicate slug, a broken link,
// a section whose module is off, a ready language with no SEO title). Warning: something hides in a
// language (ADR-0007: missing Arabic hides the item, never falls back to English) or SEO is weak.
import { LOCALES, type Locale } from "@alahillah/i18n";
import { isSafeLinkUrl } from "./links.ts";
import { PLACEHOLDER_PROFILE } from "./clone.ts";
import { SEO_HINTS } from "./pages.ts";
import type { PageFile, SiteFile } from "./schemas.ts";
import { localizeSection } from "./snapshot.ts";
import { MIN_TEXT_CONTRAST, markTextContrast } from "./theme.ts";
import type { SectionRegistry } from "./upgrades.ts";

export type CheckLevel = "blocking" | "warning";

export type CheckCode =
  /** The whole section is hidden in this language: its required text is missing. */
  | "section-text-missing"
  /** Part of the section (an optional text, a list item) is hidden in this language. */
  | "section-text-partial"
  /**
   * The page has no slug or SEO title in this language, or no menu name here while the other
   * language has one, so it is left out there. A page with no menu name in any language is published
   * outside the menu (a service template).
   */
  | "page-hidden"
  | "duplicate-slug"
  | "seo-description-missing"
  | "seo-title-long"
  | "seo-description-long"
  | "module-required"
  | "broken-link"
  /** A button that opens another website has no address, or one that isn't safe (`isSafeLinkUrl`). */
  | "link-invalid"
  /** A button that doesn't open a link still has a website address (Save would refuse it). */
  | "link-unused"
  | "photo-alt-missing"
  /** An uploaded photo that isn't one of the site's company's photos (or the site has no company). */
  | "photo-not-company"
  | "pinned-position"
  /** A ready language has no home page (the build would fail). */
  | "home-missing"
  /** Template placeholder text or photos left in a site (P1-19: "Your business" in titles). */
  | "placeholder-content"
  /**
   * A primary-colour section with a decorative mark, on a theme whose text would drop below AA
   * over the mark (`markTextContrast`). The detail is the contrast ratio.
   */
  | "mark-contrast";

export type Check = {
  level: CheckLevel;
  code: CheckCode;
  /** The page, or null for site-wide checks. */
  pageId: string | null;
  sectionId?: string;
  sectionType?: string;
  locale?: Locale;
  /** A prop name, slug, module key or page id that explains the finding. */
  detail?: string;
};

export type CheckInput = {
  site: SiteFile;
  pages: readonly PageFile[];
  registry: SectionRegistry;
  /** The modules a section type needs (the section library's `requiresModules`). */
  requiresModules: (type: string) => readonly string[];
  /** Modules switched on for the site, always-on ones included. */
  enabledModules: ReadonlySet<string>;
  /** Section types that must come first and last on every page that has them (Header, Footer). */
  pinned?: { first?: string; last?: string };
  /**
   * The ids of the site's company's photos (not deleted). Given, any other uploaded photo id is
   * blocking: the release would refuse it, and the canvas shows nothing. Left out, photo ids aren't
   * checked (callers without database access).
   */
  companyPhotoIds?: ReadonlySet<string>;
};

/** An uploaded photo's id; `placeholder:<name>` photos ship with the sections. */
const PHOTO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Section = PageFile["puck"]["content"][number];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasText(value: unknown): boolean {
  return typeof value === "string" && value.trim() !== "";
}

/** A language the site means to publish (Arabic also needs review before it goes live). */
function isReady(site: SiteFile, locale: Locale): boolean {
  return site.locales[locale].status === "ready";
}

/** Every section on a page, slot children included, in tree order. */
function allSections(content: readonly Section[], registry: SectionRegistry): Section[] {
  const out: Section[] = [];
  const visit = (section: Section) => {
    out.push(section);
    for (const slot of registry.slots(section.type)) {
      const children = section.props[slot];
      if (Array.isArray(children)) {
        for (const child of children) {
          if (isRecord(child) && typeof child["type"] === "string" && isRecord(child["props"])) {
            visit(child as Section);
          }
        }
      }
    }
  };
  content.forEach(visit);
  return out;
}

/** Calls `found` for every object inside a section's own props (not its slot children). */
function walkProps(
  props: Record<string, unknown>,
  slots: readonly string[],
  found: (value: Record<string, unknown>) => void,
) {
  const visit = (value: unknown) => {
    if (Array.isArray(value)) value.forEach(visit);
    else if (isRecord(value)) {
      found(value);
      Object.values(value).forEach(visit);
    }
  };
  for (const [key, value] of Object.entries(props)) if (!slots.includes(key)) visit(value);
}

/** Props the other language shows that this one hides: optional text, or list items. */
function hiddenProps(here: Record<string, unknown>, there: Record<string, unknown>): string[] {
  return Object.entries(there)
    .filter(([key, theirs]) => {
      const mine = here[key];
      if (mine === undefined) return true;
      return Array.isArray(mine) && Array.isArray(theirs) && mine.length < theirs.length;
    })
    .map(([key]) => key)
    .sort();
}

function sectionChecks(input: CheckInput, page: PageFile): Check[] {
  const { registry, site } = input;
  const checks: Check[] = [];
  const at = (section: Section) => ({
    pageId: page.id,
    sectionId: section.props.id,
    sectionType: section.type,
  });
  for (const section of allSections(page.puck.content, registry)) {
    const missingModules = input
      .requiresModules(section.type)
      .filter((key) => !input.enabledModules.has(key));
    for (const key of missingModules) {
      checks.push({ level: "blocking", code: "module-required", ...at(section), detail: key });
    }
    // Not drawn over a background photo (the Hero "background" layout with an image).
    const onPhoto =
      section.props["variant"] === "background" && section.props["image"] !== undefined;
    if (
      section.props["background"] === "primary" &&
      section.props["mark"] !== undefined &&
      !onPhoto
    ) {
      const ratio = markTextContrast(site.theme.values.primary);
      if (ratio < MIN_TEXT_CONTRAST) {
        checks.push({
          level: "warning",
          code: "mark-contrast",
          ...at(section),
          detail: ratio.toFixed(1),
        });
      }
    }

    // Each section on its own: slot children are checked as sections in their own right.
    const own = {
      type: section.type,
      props: Object.fromEntries(
        Object.entries(section.props).filter(
          ([key]) => !registry.slots(section.type).includes(key),
        ),
      ),
    };
    const shown = Object.fromEntries(
      LOCALES.map((locale) => [locale, localizeSection(own, locale, registry)]),
    ) as Record<Locale, ReturnType<typeof localizeSection>>;
    for (const locale of LOCALES) {
      const other = locale === "en" ? "ar" : "en";
      const here = shown[locale];
      const there = shown[other];
      if (here === null && there !== null) {
        checks.push({ level: "warning", code: "section-text-missing", ...at(section), locale });
      } else if (here !== null && there !== null) {
        for (const key of hiddenProps(here.props, there.props)) {
          checks.push({
            level: "warning",
            code: "section-text-partial",
            ...at(section),
            locale,
            detail: key,
          });
        }
      }
    }

    walkProps(section.props, registry.slots(section.type), (value) => {
      if (value["kind"] === "page") {
        const target = value["pageId"];
        if (typeof target !== "string" || !site.pages.includes(target)) {
          checks.push({
            level: "blocking",
            code: "broken-link",
            ...at(section),
            detail: typeof target === "string" ? target : "",
          });
        }
      }
      if (value["kind"] === "link" && !isSafeLinkUrl(value["url"])) {
        checks.push({
          level: "blocking",
          code: "link-invalid",
          ...at(section),
          detail: typeof value["url"] === "string" ? value["url"] : "",
        });
      }
      if (
        typeof value["kind"] === "string" &&
        value["kind"] !== "link" &&
        typeof value["url"] === "string" &&
        value["url"] !== ""
      ) {
        checks.push({
          level: "blocking",
          code: "link-unused",
          ...at(section),
          detail: value["url"],
        });
      }
      if (typeof value["photoId"] === "string") {
        const photoId = value["photoId"];
        const company = input.companyPhotoIds;
        if (company && PHOTO_UUID.test(photoId) && !company.has(photoId)) {
          checks.push({
            level: "blocking",
            code: "photo-not-company",
            ...at(section),
            detail: photoId,
          });
        }
        const alt = isRecord(value["alt"]) ? value["alt"] : {};
        for (const locale of LOCALES) {
          if (shown[locale] !== null && !hasText(alt[locale])) {
            checks.push({ level: "warning", code: "photo-alt-missing", ...at(section), locale });
          }
        }
      }
    });
  }

  const { first, last } = input.pinned ?? {};
  page.puck.content.forEach((section, index) => {
    const misplaced =
      (section.type === first && index !== 0) ||
      (section.type === last && index !== page.puck.content.length - 1);
    if (misplaced) {
      checks.push({ level: "blocking", code: "pinned-position", ...at(section) });
    }
  });
  return checks;
}

function pageChecks(input: CheckInput, page: PageFile): Check[] {
  const { site } = input;
  const checks: Check[] = [];
  for (const locale of LOCALES) {
    const slug = page.slug[locale];
    const seo = page.seo[locale];
    const nav = page.nav[locale];
    const otherHasIt = LOCALES.some((other) => other !== locale && page.slug[other] !== undefined);
    // Like the snapshot: a page with no menu name in any language is published outside the menu
    // (a service template); only a menu name missing in this language but present in another hides it.
    const navMissing = !hasText(nav) && LOCALES.some((other) => hasText(page.nav[other]));
    const hidden = slug === undefined || seo === undefined || !hasText(seo.title) || navMissing;
    if (hidden && (isReady(site, locale) || otherHasIt)) {
      checks.push({
        level: isReady(site, locale) ? "blocking" : "warning",
        code: "page-hidden",
        pageId: page.id,
        locale,
      });
    }
    if (hidden) continue;
    if (!hasText(seo.description)) {
      checks.push({ level: "warning", code: "seo-description-missing", pageId: page.id, locale });
    } else if (seo.description.length > SEO_HINTS.description) {
      checks.push({ level: "warning", code: "seo-description-long", pageId: page.id, locale });
    }
    if (seo.title.length > SEO_HINTS.title) {
      checks.push({ level: "warning", code: "seo-title-long", pageId: page.id, locale });
    }
  }
  return checks;
}

/** Text that only a template should contain: its placeholder business name and photo captions. */
/** The template's placeholder business name, per language (clone.ts). */
const PLACEHOLDER_NAMES: Partial<Record<Locale, string>> = PLACEHOLDER_PROFILE.name;

/** The template's caption on its placeholder photos, as the whole alt text. */
export const PLACEHOLDER_ALT: Readonly<Record<Locale, string>> = {
  en: "Sample photo, to be replaced with your own",
  ar: "صورة نموذجية تُستبدل بصورتك",
};

/**
 * Whether a title or menu name is, or carries as a " · " segment, the placeholder business name.
 * Exact matches only: "your business" is ordinary marketing copy in both languages
 * ("Your business deserves…", «تنمية نشاطك التجاري»), and must never block a real site.
 */
function namesPlaceholder(text: string, locale: Locale): boolean {
  const name = PLACEHOLDER_NAMES[locale];
  if (!name) return false;
  return text
    .split("·")
    .map((part) => part.trim())
    .includes(name);
}

/**
 * Leftovers from the template (P1-19). The placeholder business name as the site's name or in a
 * page title or menu blocks once a site is past draft: it would show in every browser tab ("·
 * Your business"). Placeholder photos (and their template caption) are expected on a demo, and so
 * are sections marked `sample` (made-up reviews or figures, labelled as such): both only block
 * from "approved" on.
 */
function placeholderChecks(input: CheckInput): Check[] {
  const { site } = input;
  if (site.status === "draft") return [];
  const checks: Check[] = [];
  const seen = new Set<string>();
  const add = (pageId: string | null, detail: string, level: CheckLevel) => {
    const key = `${pageId ?? ""}|${detail}`;
    if (seen.has(key)) return;
    seen.add(key);
    checks.push({ level, code: "placeholder-content", pageId, detail });
  };
  for (const locale of LOCALES) {
    if (site.profile.name[locale]?.trim() === PLACEHOLDER_NAMES[locale]) {
      add(null, PLACEHOLDER_NAMES[locale] ?? "", "blocking");
    }
  }
  const photosBlock = site.status !== "demo";
  const photoLevel: CheckLevel = photosBlock ? "blocking" : "warning";
  for (const page of input.pages) {
    for (const locale of LOCALES) {
      const texts = [page.seo[locale]?.title ?? "", page.nav[locale] ?? ""];
      if (texts.some((text) => namesPlaceholder(text, locale))) {
        add(page.id, PLACEHOLDER_NAMES[locale] ?? "", "blocking");
      }
    }
    const visit = (value: unknown) => {
      if (Array.isArray(value)) value.forEach(visit);
      else if (isRecord(value)) {
        // Sample reviews or figures (`sample: true`): fine on a demo, never on a live site.
        if (isRecord(value["props"]) && value["props"]["sample"] === true) {
          add(page.id, "sample content", photoLevel);
        }
        if (typeof value["photoId"] === "string" && value["photoId"].startsWith("placeholder:")) {
          add(page.id, "placeholder photo", photoLevel);
        }
        const alt = value["alt"];
        if (isRecord(alt) && LOCALES.some((locale) => alt[locale] === PLACEHOLDER_ALT[locale])) {
          add(page.id, PLACEHOLDER_ALT.en, photoLevel);
        }
        Object.values(value).forEach(visit);
      }
    };
    visit(page.puck.content);
  }
  return checks;
}

function siteChecks(input: CheckInput): Check[] {
  const checks: Check[] = [...placeholderChecks(input)];
  for (const locale of LOCALES) {
    const owners = new Map<string, string>();
    for (const id of input.site.pages) {
      const page = input.pages.find((candidate) => candidate.id === id);
      const slug = page?.slug[locale];
      if (page === undefined || slug === undefined) continue;
      const first = owners.get(slug);
      if (first === undefined) owners.set(slug, id);
      else {
        checks.push({
          level: "blocking",
          code: "duplicate-slug",
          pageId: id,
          locale,
          detail: slug === "" ? "(home)" : slug,
        });
      }
    }
    if (isReady(input.site, locale) && !input.pages.some((page) => page.slug[locale] === "")) {
      checks.push({ level: "blocking", code: "home-missing", pageId: null, locale });
    }
  }
  return checks;
}

/** Every finding for a site, blocking first, then in page and section order. */
export function checkDesign(input: CheckInput): Check[] {
  const ordered = input.site.pages
    .map((id) => input.pages.find((page) => page.id === id))
    .filter((page): page is PageFile => page !== undefined);
  const checks = [
    ...siteChecks(input),
    ...ordered.flatMap((page) => [...pageChecks(input, page), ...sectionChecks(input, page)]),
  ];
  return [
    ...checks.filter((check) => check.level === "blocking"),
    ...checks.filter((check) => check.level === "warning"),
  ];
}

/** True when nothing blocks. */
export function passesChecks(checks: readonly Check[]): boolean {
  return checks.every((check) => check.level !== "blocking");
}
