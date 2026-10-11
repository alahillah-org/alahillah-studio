// The sample site for unit tests: the committed snapshot, or a fresh one built from the fixture
// design after an edit (to test what a different design or catalog publishes).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  buildSnapshot,
  loadSite,
  parseSnapshot,
  type CatalogInput,
  type PageFile,
  type SiteFile,
  type Snapshot,
} from "@alahillah/engine/node";
import { sectionRegistry } from "@alahillah/sections/definitions";
import { catalogInput, parseCatalogFile } from "../scripts/build-snapshot.ts";

export const FIXTURE_SITE = fileURLToPath(
  new URL("../fixtures/sites/sample-site", import.meta.url),
);
export const FIXTURE_CATALOG = fileURLToPath(new URL("../fixtures/catalog.json", import.meta.url));
export const FIXTURE_SNAPSHOT = fileURLToPath(
  new URL("../fixtures/sample-snapshot.json", import.meta.url),
);
export const FIXTURE_PHOTOS = fileURLToPath(new URL("../fixtures/photos", import.meta.url));

/** The committed sample snapshot, parsed like the build parses it. */
export function sampleSnapshot(): Snapshot {
  return parseSnapshot(JSON.parse(readFileSync(FIXTURE_SNAPSHOT, "utf8")));
}

export type Design = { site: SiteFile; pages: PageFile[]; catalog: CatalogInput };

/** A snapshot of the fixture design and catalog after `edit` changed a copy of them. */
export function editedSnapshot(edit: (design: Design) => void): Snapshot {
  const loaded = loadSite(FIXTURE_SITE, { sectionRegistry });
  const catalog = catalogInput(parseCatalogFile(JSON.parse(readFileSync(FIXTURE_CATALOG, "utf8"))));
  const design: Design = structuredClone({ site: loaded.site, pages: [...loaded.pages], catalog });
  edit(design);
  return buildSnapshot({ ...design, engineVersion: "test", sectionRegistry });
}
