// Design file schemas (plan §13.1): site.json, pages/<id>.json, templates and their catalog seed.
// Structure only: each section's own props are validated by the SectionRegistry (P1-06).
import { LOCALES } from "@alahillah/i18n";
import { z } from "zod";
import { theme } from "./theme.ts";
import { hostname, localizedText, pageSlug, phone, slug } from "./text.ts";

export const SITE_SCHEMA_VERSION = 1;

export const SITE_STATUSES = [
  "draft",
  "demo",
  "changes_requested",
  "approved",
  "live",
  "suspended",
  "archived",
] as const;

const localeStatus = z.enum(["draft", "ready"]);

export const locales = z.strictObject({
  default: z.enum(LOCALES),
  en: z.strictObject({ status: localeStatus }),
  // Arabic publishes only when ready **and** reviewed (plan §22).
  ar: z.strictObject({ status: localeStatus, reviewed: z.boolean() }),
});

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "HH:MM (24 h)");

export const profile = z.strictObject({
  name: localizedText,
  phone: phone.exactOptional(),
  whatsapp: phone.exactOptional(),
  email: z.email().exactOptional(),
  hours: z
    .array(z.strictObject({ days: z.array(z.enum(WEEKDAYS)).min(1), open: time, close: time }))
    .default([]),
  location: z
    .strictObject({
      address: localizedText.exactOptional(),
      mapUrl: z.url({ protocol: /^https$/ }).exactOptional(),
    })
    .default({}),
  // Social links are optional per platform (partialRecord: not every key is required).
  social: z
    .partialRecord(
      z.enum(["instagram", "facebook", "tiktok", "x", "linkedin", "youtube"]),
      z.url({ protocol: /^https$/ }),
    )
    .default({}),
});

/** Per-site module switches. Which keys exist and their dependencies: @alahillah/modules. */
export const modulesConfig = z.record(slug, z.strictObject({ enabled: z.boolean() }));

export const siteFile = z
  .strictObject({
    schemaVersion: z.literal(SITE_SCHEMA_VERSION),
    slug,
    // Null only while a site is a draft (no company yet, or a test fixture).
    companyId: z.guid().nullable(),
    status: z.enum(SITE_STATUSES),
    provenance: z.strictObject({
      template: slug.nullable(),
      commit: z
        .string()
        .regex(/^[0-9a-f]{7,40}$/)
        .nullable(),
    }),
    profile,
    theme,
    modules: modulesConfig,
    locales,
    domains: z.strictObject({
      production: z.array(hostname),
      canonical: hostname.nullable(),
    }),
    // Page ids in navigation order; each is pages/<id>.json.
    pages: z.array(slug).min(1),
  })
  .superRefine((site, ctx) => {
    if (site.companyId === null && site.status !== "draft") {
      ctx.addIssue({
        code: "custom",
        path: ["companyId"],
        message: "required unless the site is a draft",
      });
    }
    if (
      site.domains.canonical !== null &&
      !site.domains.production.includes(site.domains.canonical)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["domains", "canonical"],
        message: "must be one of domains.production",
      });
    }
    if (new Set(site.pages).size !== site.pages.length) {
      ctx.addIssue({ code: "custom", path: ["pages"], message: "page ids must be unique" });
    }
  });
export type SiteFile = z.infer<typeof siteFile>;

/** A section instance as stored by Puck: `type` plus props with its `id` and version `_v`. */
export const sectionInstance = z.strictObject({
  type: z.string().regex(/^[A-Z][A-Za-z0-9]*$/, "a PascalCase section type"),
  props: z.looseObject({ id: z.string().min(1), _v: z.number().int().min(1) }),
});
export type SectionInstance = z.infer<typeof sectionInstance>;

const seo = z.strictObject({ title: z.string().min(1).max(200), description: z.string().max(400) });

export const pageFile = z.strictObject({
  id: slug,
  slug: z.strictObject({ en: pageSlug.exactOptional(), ar: pageSlug.exactOptional() }),
  nav: localizedText,
  seo: z.strictObject({ en: seo.exactOptional(), ar: seo.exactOptional() }),
  puck: z.strictObject({
    root: z.record(z.string(), z.unknown()),
    content: z.array(sectionInstance),
    // Legacy Puck zones. migrate() only turns them into slots when given a Puck config (P1-06), so
    // the loader refuses non-empty zones until then.
    zones: z.record(z.string(), z.array(sectionInstance)).exactOptional(),
  }),
});
export type PageFile = z.infer<typeof pageFile>;

/** A template's site.json: a site without an owner, domains or status (plan §11, §14). */
export const templateFile = z.strictObject({
  schemaVersion: z.literal(SITE_SCHEMA_VERSION),
  template: slug,
  /** Industry or kind of business, e.g. "cleaning", "salon" (library filter). */
  category: slug,
  title: localizedText,
  description: localizedText,
  profile,
  theme,
  modules: modulesConfig,
  locales,
  pages: z.array(slug).min(1),
});
export type TemplateFile = z.infer<typeof templateFile>;

/** catalog-seed.json: sample catalog copied into Supabase on "Use template" (plan §14.1). */
export const catalogSeed = z.strictObject({
  catalogFormat: z.literal(1),
  categories: z.array(z.strictObject({ id: slug, name: localizedText })).default([]),
  services: z
    .array(
      z.strictObject({
        id: slug,
        name: localizedText,
        description: localizedText.exactOptional(),
        priceLabel: localizedText.exactOptional(),
        category: slug.exactOptional(),
        featured: z.boolean().default(false),
        sort: z.number().int(),
      }),
    )
    .default([]),
});
export type CatalogSeed = z.infer<typeof catalogSeed>;

/** Catalog data the snapshot builder receives (read from Supabase by the caller, never here). */
export const catalogInput = z.strictObject({
  services: z.array(
    z.strictObject({
      id: z.guid(),
      name: localizedText,
      category: z.string().nullable(),
      featured: z.boolean(),
      sort: z.number().int(),
    }),
  ),
});
export type CatalogInput = z.infer<typeof catalogInput>;
