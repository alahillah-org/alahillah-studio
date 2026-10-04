// Freezes one site for a build (P0-05 spike; the engine's snapshot builder in P1-02 replaces it):
// the design files of the checked-out commit plus the catalog that the release tooling
// (apps/router/scripts/catalog-update.ts begin) read from Supabase, resolved into the one snapshot
// `next build` renders. Nothing is fetched here, and no Supabase code is imported.
//
//   node scripts/build-snapshot.ts --site-dir <repo>/sites/<slug> --catalog catalog.json \
//        --out snapshot.json
//
// Design files (plan §11): sites/<slug>/site.json lists the pages in order; each page is
// sites/<slug>/pages/<id>.json. Services never live in design files.
import { readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { parseSnapshot, SITE_SLUG, type Snapshot } from "../lib/snapshot-schema.ts";

/** Stamped into the snapshot. The real engine version comes with P1-02. */
export const ENGINE_VERSION = "0.0.0-spike-p0-05";

const PAGE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// site.json follows the engine's full schema (P1-02, checked by `pnpm designs:validate`). This spike
// reader only needs a few fields and ignores the rest until P1-10 moves it onto the engine.
const siteFileSchema = z.object({
  schemaVersion: z.literal(1),
  slug: z.string().regex(SITE_SLUG),
  // Checked in full by the snapshot schema below.
  profile: z.unknown(),
  locales: z.unknown(),
  pages: z.array(z.string().regex(PAGE_ID)).min(1),
});

export type Design = { site: z.infer<typeof siteFileSchema>; pages: unknown[] };

/**
 * The catalog file, format 1. It is written by newer tooling than this (possibly months-old)
 * commit, so unknown fields are ignored rather than refused; a new format number is a deliberate
 * break. Names are checked in full by the snapshot schema.
 */
const catalogFileSchema = z.object({
  catalogFormat: z.literal(1),
  slug: z.string().regex(SITE_SLUG),
  services: z.array(
    z.object({ id: z.guid(), name: z.record(z.string(), z.string()), sort: z.number().int() }),
  ),
});

export type CatalogFile = z.infer<typeof catalogFileSchema>;

export function parseCatalogFile(json: unknown): CatalogFile {
  return catalogFileSchema.parse(json);
}

/** Reads site.json and its pages. Page ids are validated before they become file names. */
export function readDesign(siteDir: string): Design {
  const site = siteFileSchema.parse(JSON.parse(readFileSync(join(siteDir, "site.json"), "utf8")));
  if (basename(siteDir) !== site.slug) {
    throw new Error(`site.json slug "${site.slug}" does not match its folder`);
  }
  const pages = site.pages.map((id): unknown =>
    JSON.parse(readFileSync(join(siteDir, "pages", `${id}.json`), "utf8")),
  );
  return { site, pages };
}

/** Design + catalog → a validated snapshot. Pure, so it is unit-tested. */
export function buildSnapshot(design: Design, catalog: CatalogFile): Snapshot {
  if (catalog.slug !== design.site.slug) {
    throw new Error(`the catalog is for "${catalog.slug}", the design for "${design.site.slug}"`);
  }
  const snapshot = parseSnapshot({
    snapshotVersion: 1,
    engineVersion: ENGINE_VERSION,
    site: { slug: design.site.slug, profile: design.site.profile, locales: design.site.locales },
    pages: design.pages,
    catalog: {
      services: catalog.services.map((service) => ({
        id: service.id,
        name: service.name,
        sort: service.sort,
      })),
    },
  });
  design.site.pages.forEach((id, index) => {
    if (snapshot.pages[index]?.id !== id) {
      throw new Error(`pages/${id}.json has id "${snapshot.pages[index]?.id}"`);
    }
  });
  return snapshot;
}

function main(argv: string[]) {
  const { values } = parseArgs({
    args: argv,
    options: {
      "site-dir": { type: "string" },
      catalog: { type: "string" },
      out: { type: "string" },
    },
    strict: true,
  });
  const siteDir = values["site-dir"];
  if (!siteDir || !values.catalog || !values.out) {
    throw new Error("usage: build-snapshot.ts --site-dir <dir> --catalog <file> --out <file>");
  }
  const catalog = parseCatalogFile(JSON.parse(readFileSync(values.catalog, "utf8")));
  const snapshot = buildSnapshot(readDesign(siteDir), catalog);
  writeFileSync(values.out, `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(
    JSON.stringify({
      slug: snapshot.site.slug,
      pages: snapshot.pages.length,
      services: snapshot.catalog?.services.length ?? 0,
    }),
  );
}

if (import.meta.main) {
  try {
    main(process.argv.slice(2));
  } catch (error: unknown) {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
