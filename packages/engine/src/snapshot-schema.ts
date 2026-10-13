// The snapshot's own schema (P1-10). buildSnapshot writes a snapshot; the site renderer reads one
// back from a file and validates it here before building anything, so a broken, edited or
// out-of-date snapshot fails the build instead of publishing a broken site. Text in a snapshot is
// already resolved to one locale (plain strings), so section props are checked for structure
// only: every section on a page must be listed in the snapshot's `type@_v` manifest, and the
// renderer checks that manifest against its own section registry.
import { LOCALES, type Locale } from "@alahillah/i18n";
import { z } from "zod";
import { canonicalJson } from "./canonical-json.ts";
import {
  BUSINESS_TYPES,
  FLOATING_CONTACT_MODES,
  focalPoint,
  mapUrl,
  openingHours,
  socialLinks,
} from "./schemas.ts";
import { SNAPSHOT_VERSION, SnapshotError, type Snapshot } from "./snapshot.ts";
import { hostname, pageSlug, phone, slug } from "./text.ts";
import { theme, themeToCssVariables } from "./theme.ts";

/** Resolved text: present and not blank (missing text is left out, never stored empty). */
const text = z.string().refine((value) => value.trim() !== "", "must not be blank");

const PHOTO_ID =
  /^(?:placeholder:[a-z0-9-]+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

const profile = z.strictObject({
  name: text,
  businessType: z.enum(BUSINESS_TYPES).exactOptional(),
  phone: phone.exactOptional(),
  whatsapp: phone.exactOptional(),
  email: z.email().exactOptional(),
  hours: openingHours,
  location: z.strictObject({ address: text.exactOptional(), mapUrl: mapUrl.exactOptional() }),
  social: socialLinks,
});

const section = z.strictObject({
  type: z.string().regex(/^[A-Z][A-Za-z0-9]*$/, "a PascalCase section type"),
  props: z.looseObject({ id: z.string().min(1), _v: z.number().int().min(1) }),
  catalog: z.strictObject({ services: z.array(z.guid()) }).exactOptional(),
});

const page = z.strictObject({
  id: slug,
  slug: pageSlug,
  nav: text.nullable(),
  seo: z.strictObject({ title: text, description: z.string() }),
  root: z.record(z.string(), z.unknown()),
  content: z.array(section),
});

const service = z.strictObject({
  id: z.guid(),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "lower-case ASCII words and hyphens"),
  name: text,
  description: text.exactOptional(),
  priceLabel: text.exactOptional(),
  photo: z
    .strictObject({
      photoId: z.string().regex(PHOTO_ID, "a photo id or placeholder:<name>"),
      alt: text.exactOptional(),
      focal: focalPoint,
    })
    .exactOptional(),
  category: z.string().nullable(),
  featured: z.boolean(),
  sort: z.number().int(),
});

const locale = z.strictObject({
  profile,
  pages: z.array(page).min(1),
  catalog: z.strictObject({ services: z.array(service) }),
});

export const snapshotSchema = z
  .strictObject({
    snapshotVersion: z.literal(SNAPSHOT_VERSION),
    engineVersion: z.string().min(1),
    site: z.strictObject({
      slug,
      defaultLocale: z.enum(LOCALES),
      canonicalDomain: hostname.nullable(),
      modules: z.array(slug),
      theme: theme.extend({ cssVariables: z.record(z.string(), z.string()) }),
      floatingContact: z.enum(FLOATING_CONTACT_MODES).exactOptional(),
    }),
    sections: z.array(z.string().regex(/^[A-Z][A-Za-z0-9]*@[1-9][0-9]*$/, "a type@version")),
    locales: z.partialRecord(z.enum(LOCALES), locale),
  })
  .superRefine((snapshot, ctx) => {
    const published = LOCALES.filter((l) => snapshot.locales[l] !== undefined);
    if (published.length === 0) {
      ctx.addIssue({ code: "custom", path: ["locales"], message: "no locale is published" });
    } else if (!published.includes(snapshot.site.defaultLocale)) {
      ctx.addIssue({
        code: "custom",
        path: ["site", "defaultLocale"],
        message: "must be a published locale",
      });
    }
    // The variables are derived data: they must be exactly what the theme values give, so a
    // hand-edited snapshot can't put arbitrary CSS into the page.
    const expected = canonicalJson(themeToCssVariables(snapshot.site.theme.values));
    if (canonicalJson(snapshot.site.theme.cssVariables) !== expected) {
      ctx.addIssue({
        code: "custom",
        path: ["site", "theme", "cssVariables"],
        message: "do not match the theme values",
      });
    }
    for (const l of published) {
      const data = snapshot.locales[l];
      if (!data) continue;
      const where = ["locales", l];
      const ids = new Set<string>();
      const slugs = new Set<string>();
      for (const [index, p] of data.pages.entries()) {
        if (ids.has(p.id)) {
          ctx.addIssue({
            code: "custom",
            path: [...where, "pages", index, "id"],
            message: "duplicate page id",
          });
        }
        if (slugs.has(p.slug)) {
          ctx.addIssue({
            code: "custom",
            path: [...where, "pages", index, "slug"],
            message: "duplicate slug",
          });
        }
        ids.add(p.id);
        slugs.add(p.slug);
      }
      const manifest = new Set(snapshot.sections);
      for (const [index, p] of data.pages.entries()) {
        for (const [at, section] of p.content.entries()) {
          const entry = `${section.type}@${section.props._v}`;
          if (!manifest.has(entry)) {
            ctx.addIssue({
              code: "custom",
              path: [...where, "pages", index, "content", at],
              message: `${entry} is not in the snapshot's sections`,
            });
          }
        }
      }
      if (!slugs.has("")) {
        ctx.addIssue({ code: "custom", path: [...where, "pages"], message: "no home page" });
      }
      const services = new Set<string>();
      for (const [index, s] of data.catalog.services.entries()) {
        if (services.has(s.id) || services.has(s.slug)) {
          ctx.addIssue({
            code: "custom",
            path: [...where, "catalog", "services", index],
            message: "duplicate service id or slug",
          });
        }
        services.add(s.id);
        services.add(s.slug);
      }
    }
  });

// Compile-time check: whatever the schema accepts is a Snapshot as buildSnapshot types it.
type Parsed = z.output<typeof snapshotSchema>;
const assignable: (value: Parsed) => Snapshot = (value) => value;
void assignable;

/** Snapshot text read from a file: validated, or a SnapshotError listing every problem. */
export function parseSnapshot(json: unknown): Snapshot {
  const result = snapshotSchema.safeParse(json);
  if (!result.success) {
    throw new SnapshotError(`Invalid site snapshot:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

/** The locales a snapshot publishes, in the fixed order of LOCALES. */
export function snapshotLocales(snapshot: Snapshot): Locale[] {
  return LOCALES.filter((l) => snapshot.locales[l] !== undefined);
}
