// Freezes one site for a build (plan §18.2 step 1): the design files of the checked-out commit
// plus the catalog the release tooling read from Supabase, resolved by the engine's snapshot
// builder into the one snapshot `next build` renders. Nothing is fetched here, and no Supabase code
// is imported: the workflow (P1-11) writes the catalog file.
//
//   node scripts/build-snapshot.ts --site-dir <repo>/sites/<slug> --catalog catalog.json \
//        --out snapshot.json [--engine-version <commit>]
//
// The design goes through the full load pipeline with the real section registry (Puck migrate,
// upgrades, validation), so an invalid design fails here, before any build.
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  buildSnapshot,
  loadSite,
  serializeSnapshot,
  SITE_SCHEMA_VERSION,
  type CatalogInput,
  type Snapshot,
} from "@alahillah/engine/node";
import { sectionRegistry } from "@alahillah/sections/definitions";
import { z } from "zod";

/**
 * The catalog file, format 1 (written by apps/router/scripts/catalog-update.ts, P0-05, and by the
 * P1-11 workflow). It may come from newer tooling than this commit, so unknown fields are ignored;
 * the detail fields arrived with P1-10 and are optional. A new format number is a deliberate break.
 */
const text = z.record(z.string(), z.string());
const catalogFileSchema = z.object({
  catalogFormat: z.literal(1),
  slug: z.string(),
  services: z.array(
    z.object({
      id: z.guid(),
      name: text,
      description: text.nullable().optional(),
      priceLabel: text.nullable().optional(),
      photo: z
        .object({
          id: z.guid(),
          alt: text.nullable(),
          focal: z.object({ x: z.number(), y: z.number() }),
        })
        .nullable()
        .optional(),
      category: z.string().nullable().optional(),
      featured: z.boolean().optional(),
      sort: z.number().int(),
    }),
  ),
});
export type CatalogFile = z.infer<typeof catalogFileSchema>;

export function parseCatalogFile(json: unknown): CatalogFile {
  return catalogFileSchema.parse(json);
}

/** The engine's catalog input (checked again strictly by buildSnapshot's types and schema). */
export function catalogInput(file: CatalogFile): CatalogInput {
  return {
    services: file.services.map((service) => ({
      id: service.id,
      name: service.name,
      ...(service.description === undefined ? {} : { description: service.description }),
      ...(service.priceLabel === undefined ? {} : { priceLabel: service.priceLabel }),
      ...(service.photo === undefined ? {} : { photo: service.photo }),
      category: service.category ?? null,
      featured: service.featured ?? false,
      sort: service.sort,
    })),
  };
}

/** Design folder + catalog file → a validated snapshot. */
export function snapshotFromFiles(
  siteDir: string,
  catalog: CatalogFile,
  engineVersion: string,
): Snapshot {
  const { site, pages } = loadSite(siteDir, { sectionRegistry });
  if (site.schemaVersion !== SITE_SCHEMA_VERSION) {
    throw new Error(`unexpected site schema version ${site.schemaVersion}`);
  }
  if (catalog.slug !== site.slug) {
    throw new Error(`the catalog is for "${catalog.slug}", the design for "${site.slug}"`);
  }
  return buildSnapshot({
    site,
    pages,
    catalog: catalogInput(catalog),
    engineVersion,
    sectionRegistry,
  });
}

function main(argv: string[]) {
  const { values } = parseArgs({
    args: argv,
    options: {
      "site-dir": { type: "string" },
      catalog: { type: "string" },
      out: { type: "string" },
      "engine-version": { type: "string" },
    },
    strict: true,
  });
  const siteDir = values["site-dir"];
  if (!siteDir || !values.catalog || !values.out) {
    throw new Error(
      "usage: build-snapshot.ts --site-dir <dir> --catalog <file> --out <file> [--engine-version <v>]",
    );
  }
  const catalog = parseCatalogFile(JSON.parse(readFileSync(values.catalog, "utf8")));
  const snapshot = snapshotFromFiles(siteDir, catalog, values["engine-version"] ?? "dev");
  writeFileSync(values.out, serializeSnapshot(snapshot));
  console.log(
    JSON.stringify({
      slug: snapshot.site.slug,
      locales: Object.keys(snapshot.locales),
      sections: snapshot.sections.length,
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
