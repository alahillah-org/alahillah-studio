// Page management for the studio editor's Pages panel (P1-09): add, rename, reorder and delete
// pages, and set each page's slug and SEO per locale. Pure: the studio writes the result with
// writeSite. A refused change says why (a code the studio turns into a message), never throws.
import { LOCALES, type Locale } from "@alahillah/i18n";
import type { PageFile, SiteFile } from "./schemas.ts";
import { pageSlug, slug, type LocalizedText } from "./text.ts";

export type SiteDesign = { site: SiteFile; pages: readonly PageFile[] };

export type PageProblem =
  | "invalid-id"
  | "duplicate-id"
  | "unknown-page"
  | "invalid-slug"
  | "duplicate-slug"
  | "home-page"
  | "last-page"
  | "nav-required"
  | "seo-title-required"
  | "seo-too-long";

export type PageResult = { ok: true; design: SiteDesign } | { ok: false; problem: PageProblem };

/** SEO lengths search engines show in full (hints, not limits; the schema allows 200 and 400). */
export const SEO_HINTS = { title: 60, description: 160 } as const;
/** The schema's limits for a page's SEO text. */
export const SEO_LIMITS = { title: 200, description: 400 } as const;

/** The home page: the one whose slug is "" in a language. */
export function isHomePage(page: PageFile): boolean {
  return LOCALES.some((locale) => page.slug[locale] === "");
}

const ok = (design: SiteDesign): PageResult => ({ ok: true, design });
const refuse = (problem: PageProblem): PageResult => ({ ok: false, problem });

function update(design: SiteDesign, id: string, change: (page: PageFile) => PageFile) {
  return { ...design, pages: design.pages.map((page) => (page.id === id ? change(page) : page)) };
}

const hasText = (text: LocalizedText) =>
  LOCALES.some((locale) => (text[locale] ?? "").trim() !== "");

/**
 * A new page after `afterId` (or at the end) with the given sections (the studio copies the
 * site's header and footer), an English slug equal to its id and no SEO yet.
 */
export function addPage(
  design: SiteDesign,
  input: { id: string; nav: LocalizedText; content: PageFile["puck"]["content"]; afterId?: string },
): PageResult {
  if (!slug.safeParse(input.id).success) return refuse("invalid-id");
  if (design.site.pages.includes(input.id)) return refuse("duplicate-id");
  if (!hasText(input.nav)) return refuse("nav-required");
  if (design.pages.some((page) => page.slug.en === input.id)) return refuse("duplicate-slug");
  const page: PageFile = {
    id: input.id,
    slug: { en: input.id },
    nav: input.nav,
    seo: {},
    puck: { root: {}, content: input.content },
  };
  const at =
    input.afterId === undefined
      ? design.site.pages.length
      : design.site.pages.indexOf(input.afterId) + 1;
  const pages = [...design.site.pages];
  pages.splice(at <= 0 ? pages.length : at, 0, input.id);
  return ok({ site: { ...design.site, pages }, pages: [...design.pages, page] });
}

/** The navigation label (what visitors see in the menu) in both languages. */
export function renamePage(design: SiteDesign, id: string, nav: LocalizedText): PageResult {
  if (!design.site.pages.includes(id)) return refuse("unknown-page");
  if (!hasText(nav)) return refuse("nav-required");
  return ok(update(design, id, (page) => ({ ...page, nav })));
}

/** Moves a page one place in the navigation. The ends stay put. */
export function movePage(design: SiteDesign, id: string, by: -1 | 1): PageResult {
  const pages = [...design.site.pages];
  const from = pages.indexOf(id);
  if (from === -1) return refuse("unknown-page");
  const to = from + by;
  if (to < 0 || to >= pages.length) return ok(design);
  [pages[from], pages[to]] = [pages[to] as string, pages[from] as string];
  return ok({ ...design, site: { ...design.site, pages } });
}

/** Deletes a page. The home page and the last page stay. Links to it show up in the checks. */
export function deletePage(design: SiteDesign, id: string): PageResult {
  const page = design.pages.find((candidate) => candidate.id === id);
  if (!page) return refuse("unknown-page");
  if (isHomePage(page)) return refuse("home-page");
  if (design.site.pages.length === 1) return refuse("last-page");
  return ok({
    site: { ...design.site, pages: design.site.pages.filter((other) => other !== id) },
    pages: design.pages.filter((other) => other.id !== id),
  });
}

/**
 * A page's slug in one language: "" is the home page; undefined leaves the page out of that
 * language. Slugs are unique per language (the loader refuses duplicates).
 */
export function setPageSlug(
  design: SiteDesign,
  id: string,
  locale: Locale,
  value: string | undefined,
): PageResult {
  if (!design.site.pages.includes(id)) return refuse("unknown-page");
  if (value !== undefined) {
    if (!pageSlug.safeParse(value).success) return refuse("invalid-slug");
    const taken = design.pages.some((page) => page.id !== id && page.slug[locale] === value);
    if (taken) return refuse("duplicate-slug");
  }
  return ok(
    update(design, id, (page) => {
      const { [locale]: _dropped, ...rest } = page.slug;
      return { ...page, slug: value === undefined ? rest : { ...rest, [locale]: value } };
    }),
  );
}

/** A page's SEO title and description in one language; null removes them. */
export function setPageSeo(
  design: SiteDesign,
  id: string,
  locale: Locale,
  seo: { title: string; description: string } | null,
): PageResult {
  if (!design.site.pages.includes(id)) return refuse("unknown-page");
  if (seo !== null) {
    if (seo.title.trim() === "") return refuse("seo-title-required");
    if (seo.title.length > SEO_LIMITS.title || seo.description.length > SEO_LIMITS.description) {
      return refuse("seo-too-long");
    }
  }
  return ok(
    update(design, id, (page) => {
      const { [locale]: _dropped, ...rest } = page.seo;
      return { ...page, seo: seo === null ? rest : { ...rest, [locale]: seo } };
    }),
  );
}
