// Copying designs between templates and sites (plan §14). Pure: the studio does the file system
// and Supabase parts. "Use template" copies, and nothing links a site to its template afterwards
// (ADR-0001, .claude/rules/sections.md).
import type { Locale } from "@alahillah/i18n";
import type { CatalogSeed, PageFile, SiteFile, TemplateFile } from "./schemas.ts";
import type { LocalizedText } from "./text.ts";
import type { SectionRegistry } from "./upgrades.ts";

type Profile = SiteFile["profile"];
type Section = PageFile["puck"]["content"][number];

/** The business details a template carries instead of a real company's (plan §14.2 step 3). */
export const PLACEHOLDER_PROFILE: Profile = {
  name: { en: "Your business", ar: "نشاطك التجاري" },
  hours: [],
  location: {},
  social: {},
};

/** The price a template's sample services show (plan §14.2 step 2: no real prices). */
export const PLACEHOLDER_PRICE: LocalizedText = { en: "Price on request", ar: "السعر عند الطلب" };

/**
 * What a customer's own photo becomes in a template: a template placeholder, never their Supabase
 * photo id (security review P1-07 H1: a template must not point at one company's photos, or a site
 * made from it would show them).
 */
export const PLACEHOLDER_PHOTO = "placeholder:about";

const isPlaceholderPhoto = (value: string) => value.startsWith("placeholder:");

/** Every `photoId` in a JSON value (sections, slot children, arrays), with a replacer. */
function mapPhotoIds(value: unknown, replace: (photoId: string) => string): unknown {
  if (Array.isArray(value)) return value.map((item) => mapPhotoIds(item, replace));
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [
      key,
      key === "photoId" && typeof child === "string" ? replace(child) : mapPhotoIds(child, replace),
    ]),
  );
}

/** The customer photo ids a design still references (none in a template). */
export function customerPhotoIds(pages: readonly PageFile[]): string[] {
  const found: string[] = [];
  mapPhotoIds(pages, (photoId) => {
    if (!isPlaceholderPhoto(photoId)) found.push(photoId);
    return photoId;
  });
  return found;
}

export type NewId = () => string;
const randomId: NewId = () => globalThis.crypto.randomUUID();

/**
 * Every section gets a new id, slot children included (plan §14.4: "copied, new IDs"). Array item
 * ids stay: they only need to be unique within their list (ADR-0010).
 */
export function withNewSectionIds(
  pages: readonly PageFile[],
  registry: SectionRegistry,
  newId: NewId = randomId,
): PageFile[] {
  const renew = (sections: readonly Section[]): Section[] =>
    sections.map((section) => {
      let props: Section["props"] = { ...section.props, id: newId() };
      for (const slot of registry.slots(section.type)) {
        const children = props[slot];
        if (Array.isArray(children)) props = { ...props, [slot]: renew(children as Section[]) };
      }
      return { ...section, props };
    });
  return pages.map((page) => ({
    ...page,
    puck: { ...page.puck, content: renew(page.puck.content) },
  }));
}

export type NewSiteInput = {
  slug: string;
  companyId: string;
  /** The template's name and the commit it was copied at. */
  provenance: { template: string; commit: string | null };
  name: LocalizedText;
  defaultLocale: Locale;
  phone?: string;
  whatsapp?: string;
  email?: string;
  /** Module switches from the chosen website type (plan §14.1 step 6). */
  modules: SiteFile["modules"];
};

/** "Use template": a draft site from a template, with the customer's details (plan §14.1). */
export function siteFromTemplate(
  template: { template: TemplateFile; pages: readonly PageFile[] },
  input: NewSiteInput,
  registry: SectionRegistry,
  newId: NewId = randomId,
): { site: SiteFile; pages: PageFile[] } {
  const { template: source } = template;
  // A template only carries placeholders: refuse a real photo id (e.g. a hand-edited template).
  const photos = customerPhotoIds(template.pages);
  if (photos.length > 0) {
    throw new Error(
      `The template references customer photos (${photos.join(", ")}); use placeholders.`,
    );
  }
  const profile: Profile = {
    ...PLACEHOLDER_PROFILE,
    name: input.name,
    ...(input.phone ? { phone: input.phone } : {}),
    ...(input.whatsapp ? { whatsapp: input.whatsapp } : {}),
    ...(input.email ? { email: input.email } : {}),
  };
  const site: SiteFile = {
    schemaVersion: source.schemaVersion,
    slug: input.slug,
    companyId: input.companyId,
    status: "draft",
    provenance: input.provenance,
    profile,
    theme: source.theme,
    modules: input.modules,
    ...(source.floatingContact ? { floatingContact: source.floatingContact } : {}),
    // Every language starts as a draft: Arabic publishes only after review (plan §22).
    locales: {
      default: input.defaultLocale,
      en: { status: "draft" },
      ar: { status: "draft", reviewed: false },
    },
    domains: { production: [], canonical: null },
    pages: [...source.pages],
  };
  return { site, pages: withNewSectionIds(template.pages, registry, newId) };
}

export type NewTemplateInput = {
  template: string;
  category: string;
  title: LocalizedText;
  description: LocalizedText;
};

/**
 * "Save as template": the design of a site without anything that belongs to the customer: no
 * company, status, domains or provenance, a placeholder profile, draft languages (plan §14.2).
 */
export function templateFromSite(
  site: { site: SiteFile; pages: readonly PageFile[] },
  input: NewTemplateInput,
  registry: SectionRegistry,
  newId: NewId = randomId,
): { template: TemplateFile; pages: PageFile[] } {
  const { site: source } = site;
  const template: TemplateFile = {
    schemaVersion: source.schemaVersion,
    template: input.template,
    category: input.category,
    title: input.title,
    description: input.description,
    profile: PLACEHOLDER_PROFILE,
    theme: source.theme,
    modules: source.modules,
    ...(source.floatingContact ? { floatingContact: source.floatingContact } : {}),
    locales: {
      default: source.locales.default,
      en: { status: "draft" },
      ar: { status: "draft", reviewed: false },
    },
    pages: [...source.pages],
  };
  // The customer's photos become placeholders (their ids belong to the company, plan §14.4).
  const pages = site.pages.map(
    (page) =>
      mapPhotoIds(page, (id) => (isPlaceholderPhoto(id) ? id : PLACEHOLDER_PHOTO)) as PageFile,
  );
  return { template, pages: withNewSectionIds(pages, registry, newId) };
}

/** A catalog row as Supabase returns it to the studio (staff session). */
export type CatalogRow = {
  name: LocalizedText;
  categoryName: LocalizedText | null;
  priceLabel: LocalizedText | null;
  featured: boolean;
  sort: number;
};

function slugify(text: string | undefined, fallback: string, taken: Set<string>): string {
  const base =
    (text ?? "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || fallback;
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
  taken.add(id);
  return id;
}

/**
 * A site's catalog as a template's `catalog-seed.json`: service and category names stay (they are
 * generic: "Deep cleaning"), prices become a placeholder and descriptions are dropped, because they
 * are the business's own text (plan §14.2 step 2). The result is sample data (P1-15).
 */
export function catalogSeedFromRows(rows: readonly CatalogRow[]): CatalogSeed {
  const categoryIds = new Map<string, string>();
  const taken = new Set<string>();
  const categories: CatalogSeed["categories"] = [];
  for (const row of rows) {
    if (!row.categoryName) continue;
    const key = JSON.stringify(row.categoryName);
    if (categoryIds.has(key)) continue;
    const id = slugify(row.categoryName.en, `category-${categoryIds.size + 1}`, taken);
    categoryIds.set(key, id);
    categories.push({ id, name: row.categoryName });
  }
  const serviceIds = new Set<string>();
  const services: CatalogSeed["services"] = [...rows]
    .sort((a, b) => a.sort - b.sort)
    .map((row, index) => {
      const category = row.categoryName
        ? categoryIds.get(JSON.stringify(row.categoryName))
        : undefined;
      return {
        id: slugify(row.name.en, `service-${index + 1}`, serviceIds),
        name: row.name,
        ...(row.priceLabel ? { priceLabel: PLACEHOLDER_PRICE } : {}),
        ...(category ? { category } : {}),
        featured: row.featured,
        sort: index + 1,
      };
    });
  return { catalogFormat: 1, sample: true, categories, services };
}
