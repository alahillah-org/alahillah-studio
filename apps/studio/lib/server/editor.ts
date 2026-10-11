// Loading and saving a site's design for the visual editor (P1-09). Save writes only the pages the
// developer changed (and site.json), never the others: the loader upgrades pages in memory, and
// writing those back would rewrite a delivered site's stored sections (CLAUDE.md rule 2). A hash of
// the files on disk guards against overwriting changes made since the editor opened them (another
// tab, a `git pull`).
import {
  DesignError,
  loadSite,
  pageFile,
  slug,
  writeSite,
  type PageFile,
  type SectionRegistry,
  type SiteFile,
} from "@alahillah/engine/node";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

/** A refusal the editor shows as it is (a conflict, an older file format). */
export class EditorError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EditorError";
  }
}

/** A fingerprint of site.json and every page file, as stored on disk. */
export function designHash(dir: string): string {
  const hash = createHash("sha256");
  const add = (file: string) => {
    hash.update(`${file}\0`);
    hash.update(readFileSync(path.join(dir, file)));
    hash.update("\0");
  };
  add("site.json");
  const pages = path.join(dir, "pages");
  if (existsSync(pages)) {
    for (const name of readdirSync(pages)
      .filter((file) => file.endsWith(".json"))
      .sort()) {
      add(`pages/${name}`);
    }
  }
  return hash.digest("hex");
}

export type EditorDesign = { site: SiteFile; pages: PageFile[]; baseHash: string };

/** The site as the editor shows it: upgraded in memory and validated, plus its hash. */
export function loadDesign(dir: string, registry: SectionRegistry): EditorDesign {
  const baseHash = designHash(dir);
  const { site, pages, upgrades } = loadSite(dir, { sectionRegistry: registry });
  if (upgrades.some((step) => step.step === "file-format")) {
    throw new EditorError(
      "This site's files use an older format. Upgrade the site before editing it.",
    );
  }
  return { site, pages, baseHash };
}

export const saveDesignInput = z.strictObject({
  baseHash: z.string().regex(/^[0-9a-f]{64}$/),
  /** The page list in navigation order (the Pages panel can add, reorder and delete). */
  pageIds: z
    .array(slug)
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length, "a page is listed twice"),
  /** Pages the developer changed or added; every other page is taken from disk. */
  changed: z.array(pageFile),
});
export type SaveDesignInput = z.input<typeof saveDesignInput>;

export async function saveDesign(
  dir: string,
  input: SaveDesignInput,
  registry: SectionRegistry,
): Promise<{ written: string[]; baseHash: string }> {
  const { baseHash, pageIds, changed } = saveDesignInput.parse(input);
  if (designHash(dir) !== baseHash) {
    throw new EditorError(
      "The site's files changed since the editor opened them (another tab or a git pull). Your edits are kept as a draft: reload the editor to see the files on disk.",
    );
  }
  const current = loadDesign(dir, registry);
  const byId = new Map(current.pages.map((page) => [page.id, page]));
  for (const page of changed) byId.set(page.id, page);
  const missing = pageIds.filter((id) => !byId.has(id));
  if (missing.length > 0) {
    throw new DesignError(
      dir,
      missing.map((id) => `pages/${id}.json: no such page`),
    );
  }
  // Only the page list changes in site.json: identity, status and settings come from disk.
  const site: SiteFile = { ...current.site, pages: pageIds };
  const pages = pageIds.map((id) => byId.get(id) as PageFile);
  const removePages = current.site.pages.filter((id) => !pageIds.includes(id));
  const { written } = await writeSite(
    dir,
    { site, pages },
    {
      sectionRegistry: registry,
      onlyPages: changed.map((page) => page.id).filter((id) => pageIds.includes(id)),
      removePages,
      // site.json only holds the page list among what the editor changes.
      writeSiteJson: removePages.length > 0 || pageIds.join("\n") !== current.site.pages.join("\n"),
    },
  );
  return { written, baseHash: designHash(dir) };
}
