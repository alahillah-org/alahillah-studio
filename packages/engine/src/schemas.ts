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

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "HH:MM (24 h)");

/** Opening hours: one entry per group of days with the same times. */
export const openingHours = z.array(
  z.strictObject({ days: z.array(z.enum(WEEKDAYS)).min(1), open: time, close: time }),
);

export const SOCIAL_NETWORKS = [
  "instagram",
  "facebook",
  "tiktok",
  "x",
  "linkedin",
  "youtube",
] as const;
// Social links are optional per platform (partialRecord: not every key is required).
export const socialLinks = z.partialRecord(z.enum(SOCIAL_NETWORKS), z.url({ protocol: /^https$/ }));

export const mapUrl = z.url({ protocol: /^https$/ });

/**
 * schema.org types a business can declare for its structured data (P1-10). Google asks for "the
 * most specific LocalBusiness sub-type possible"; without one the site is a plain LocalBusiness.
 * Ids are stored in site files, so the list is append-only.
 */
export const BUSINESS_TYPES = [
  "HomeAndConstructionBusiness",
  "Electrician",
  "GeneralContractor",
  "HVACBusiness",
  "HousePainter",
  "Locksmith",
  "MovingCompany",
  "Plumber",
  "RoofingContractor",
  "HealthAndBeautyBusiness",
  "BeautySalon",
  "DaySpa",
  "HairSalon",
  "HealthClub",
  "NailSalon",
  "AutomotiveBusiness",
  "AutoBodyShop",
  "AutoRental",
  "AutoRepair",
  "AutoWash",
  "FoodEstablishment",
  "Bakery",
  "CafeOrCoffeeShop",
  "FastFoodRestaurant",
  "IceCreamShop",
  "Restaurant",
  "ProfessionalService",
  "AccountingService",
  "Attorney",
  "Notary",
  "InsuranceAgency",
  "RealEstateAgent",
  "TravelAgency",
  "EmploymentAgency",
  "MedicalBusiness",
  "Dentist",
  "Optician",
  "Pharmacy",
  "DryCleaningOrLaundry",
  "ChildCare",
  "SportsActivityLocation",
  "ExerciseGym",
  "Store",
  "ClothingStore",
  "ElectronicsStore",
  "Florist",
  "FurnitureStore",
  "GroceryStore",
  "HardwareStore",
  "JewelryStore",
  "PetStore",
  "ShoeStore",
] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];

export const profile = z.strictObject({
  name: localizedText,
  /** schema.org type for structured data; a plain LocalBusiness when unset. */
  businessType: z.enum(BUSINESS_TYPES).exactOptional(),
  phone: phone.exactOptional(),
  whatsapp: phone.exactOptional(),
  email: z.email().exactOptional(),
  hours: openingHours.default([]),
  location: z
    .strictObject({
      address: localizedText.exactOptional(),
      mapUrl: mapUrl.exactOptional(),
    })
    .default({}),
  social: socialLinks.default({}),
});

/** A Turnstile widget group, as the api Worker names its secrets (TURNSTILE_SECRET_<GROUP>). */
export const turnstileGroup = z
  .string()
  .max(32)
  .regex(/^[a-z0-9]+(_[a-z0-9]+)*$/, "lower-case letters and digits, groups joined by _");

/** The site-level floating contact button (plan §15.3, P1-19): which contact it offers. */
export const FLOATING_CONTACT_MODES = ["whatsapp", "call", "both"] as const;
export type FloatingContactMode = (typeof FLOATING_CONTACT_MODES)[number];
/** Optional (P1-19): absent keeps the button off and older files valid as they are. */
const floatingContact = z.enum(FLOATING_CONTACT_MODES).exactOptional();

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
      // The Turnstile widget group whose hostnames include these domains (P1-05, P1-11). Publish
      // mirrors it to sites.turnstile_group and builds the forms with that group's site key.
      turnstileGroup: turnstileGroup.exactOptional(),
      // Before the launch gate only (ADR-0020): a publish to the dev target also points these
      // domains, which reach the dev router as custom hostnames on the preview zone. Absent: off.
      servedFromDev: z.literal(true).exactOptional(),
    }),
    // Page ids in navigation order; each is pages/<id>.json.
    pages: z.array(slug).min(1),
    // Email to the visitor after a form (P1-13): "We received your request", with Reply-To the
    // business (profile.email, which publish requires when this is on). Absent: off.
    notifications: z.strictObject({ visitorConfirmation: z.boolean() }).exactOptional(),
    floatingContact,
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
  floatingContact,
});
export type TemplateFile = z.infer<typeof templateFile>;

/** catalog-seed.json: sample catalog copied into Supabase on "Use template" (plan §14.1). */
export const catalogSeed = z.strictObject({
  catalogFormat: z.literal(1),
  /**
   * Marks the rows as sample data (P1-15): they show what a catalog looks like, and the business
   * replaces them. Absent in older seeds.
   */
  sample: z.literal(true).exactOptional(),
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

/** A focal point: 0–1 from the image's own top-left corner (photos.focal_x, focal_y). */
export const focalPoint = z.strictObject({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

/**
 * Catalog data the snapshot builder receives (read from Supabase by the caller, never here).
 * Detail fields are optional, so older callers (the P0-05 catalog file: id, name, sort) still fit.
 */
export const catalogInput = z.strictObject({
  services: z.array(
    z.strictObject({
      id: z.guid(),
      name: localizedText,
      /** services.short_desc */
      description: localizedText.nullable().exactOptional(),
      /** services.price_label */
      priceLabel: localizedText.nullable().exactOptional(),
      /** services.photo_id with that photo's alt text and focal point. */
      photo: z
        .strictObject({ id: z.guid(), alt: localizedText.nullable(), focal: focalPoint })
        .nullable()
        .exactOptional(),
      category: z.string().nullable(),
      featured: z.boolean(),
      sort: z.number().int(),
    }),
  ),
});
export type CatalogInput = z.infer<typeof catalogInput>;
