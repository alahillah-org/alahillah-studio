// Spike snapshot format (P0-03). The real design-file schemas, upgrade pipeline and snapshot
// builder come from @alahillah/engine (P1-02). This mirrors the plan §13.1 shape closely enough
// to render a few static sections on two pages per locale.
import { LOCALES } from "@alahillah/i18n";
import { z } from "zod";

const SEGMENT = "[a-z0-9]+(?:-[a-z0-9]+)*";

/** Site slug. It is also the R2 prefix `sites/<slug>/`, so it must match the router's pattern. */
export const SITE_SLUG = new RegExp(`^${SEGMENT}$`);

/** Page slug per locale: "" for the home page, otherwise ASCII segments joined by "/". */
const PAGE_SLUG = new RegExp(`^(?:${SEGMENT}(?:/${SEGMENT})*)?$`);

/** Reserved for the per-locale not-found page that the renderer adds to every locale. */
export const NOT_FOUND_SLUG = "404";

const localized = z.strictObject({
  en: z.string().exactOptional(),
  ar: z.string().exactOptional(),
});

const image = z.strictObject({
  // Only placeholder files shipped in public/. Real photos are pre-generated variants (P1-10).
  src: z.string().regex(/^\/placeholders\/[a-z0-9-]+\.svg$/),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  alt: localized,
});

const sectionBase = { id: z.string().min(1), _v: z.literal(1) };

/**
 * Catalog services, read from Supabase at build time (P0-05). Design files never hold them:
 * owners edit them in the portal, and a catalog update rebuilds the live design with them.
 */
const service = z.strictObject({
  id: z.guid(),
  name: localized,
  sort: z.number().int(),
});

const section = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("Hero"),
    props: z.strictObject({
      ...sectionBase,
      title: localized,
      subtitle: localized,
      image: image.exactOptional(),
    }),
  }),
  z.strictObject({
    type: z.literal("TextBlock"),
    props: z.strictObject({ ...sectionBase, heading: localized, body: localized }),
  }),
  z.strictObject({
    type: z.literal("ImageText"),
    props: z.strictObject({ ...sectionBase, heading: localized, body: localized, image }),
  }),
  // A catalog section stores which services to show, never the services (plan §13.1).
  z.strictObject({
    type: z.literal("ServicesGrid"),
    props: z.strictObject({ ...sectionBase, heading: localized, source: z.literal("all") }),
  }),
]);

const seo = z.strictObject({ title: z.string(), description: z.string() });

const page = z.strictObject({
  id: z.string().regex(new RegExp(`^${SEGMENT}$`)),
  slug: z.strictObject({
    en: z.string().regex(PAGE_SLUG).exactOptional(),
    ar: z.string().regex(PAGE_SLUG).exactOptional(),
  }),
  nav: localized,
  seo: z.strictObject({ en: seo.exactOptional(), ar: seo.exactOptional() }),
  puck: z.strictObject({
    root: z.record(z.string(), z.unknown()),
    content: z.array(section),
  }),
});

const localeStatus = z.enum(["draft", "ready"]);

export const snapshotSchema = z
  .strictObject({
    snapshotVersion: z.literal(1),
    engineVersion: z.string().min(1),
    site: z.strictObject({
      slug: z.string().regex(SITE_SLUG),
      profile: z.strictObject({ name: localized }),
      locales: z.strictObject({
        default: z.enum(LOCALES),
        en: z.strictObject({ status: localeStatus }),
        ar: z.strictObject({ status: localeStatus, reviewed: z.boolean() }),
      }),
    }),
    pages: z.array(page).min(1),
    catalog: z.strictObject({ services: z.array(service) }).exactOptional(),
  })
  .superRefine((snapshot, ctx) => {
    const ids = new Set<string>();
    for (const [index, p] of snapshot.pages.entries()) {
      if (ids.has(p.id)) {
        ctx.addIssue({ code: "custom", path: ["pages", index, "id"], message: "duplicate id" });
      }
      ids.add(p.id);
    }
    for (const locale of LOCALES) {
      const seen = new Set<string>();
      for (const [index, p] of snapshot.pages.entries()) {
        const slug = p.slug[locale];
        if (slug === undefined) continue;
        const path = ["pages", index, "slug", locale];
        if (slug.split("/")[0] === NOT_FOUND_SLUG) {
          ctx.addIssue({ code: "custom", path, message: `"${NOT_FOUND_SLUG}" is reserved` });
        }
        if (seen.has(slug)) ctx.addIssue({ code: "custom", path, message: "duplicate slug" });
        seen.add(slug);
      }
    }
  });

export type Snapshot = z.infer<typeof snapshotSchema>;
export type Page = Snapshot["pages"][number];
export type Section = Page["puck"]["content"][number];
export type Catalog = NonNullable<Snapshot["catalog"]>;
export type CatalogService = Catalog["services"][number];

/** Validates parsed JSON. Throws a readable error so a bad snapshot fails the build. */
export function parseSnapshot(json: unknown): Snapshot {
  const result = snapshotSchema.safeParse(json);
  if (!result.success) {
    throw new Error(`Invalid site snapshot:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
