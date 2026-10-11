// Writer for `sites/<slug>/` and `templates/<name>/` (plan §11). Used by the studio only: it saves
// what the developer edited, never as a side effect of loading. Validates first, writes keys in canonical order,
// formats with the repo's Prettier config (so `pnpm format:check` stays clean) and replaces each
// file atomically (temp file + rename in the same folder).
import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";
import * as prettier from "prettier";
import { canonicalJson } from "./canonical-json.ts";
import { DesignError, validateSite, validateTemplate } from "./loader.ts";
import {
  catalogSeed,
  type CatalogSeed,
  type PageFile,
  type SiteFile,
  type TemplateFile,
} from "./schemas.ts";
import { SLUG } from "./text.ts";
import type { SectionRegistry } from "./upgrades.ts";

export type SiteDocument = { site: SiteFile; pages: readonly PageFile[] };
export type TemplateDocument = {
  template: TemplateFile;
  pages: readonly PageFile[];
  catalogSeed: CatalogSeed;
};

export type WriteOptions = {
  sectionRegistry: SectionRegistry;
  /**
   * Write `site.json` only (site settings). The pages are still validated, but never rewritten:
   * pages from the loader are upgraded in memory, and saving them would rewrite a delivered site's
   * stored sections (CLAUDE.md rule 2).
   */
  siteJsonOnly?: boolean;
  /**
   * Write these pages (by id) and `site.json` only: the studio editor saves the pages it edited and
   * never rewrites the others (rule 2). Every page is still validated.
   */
  onlyPages?: readonly string[];
  /**
   * Page ids the developer deleted: their files are removed after `site.json` stops listing them.
   * Each must be absent from `site.pages`.
   */
  removePages?: readonly string[];
  /** False leaves site.json as it is (an editor save that kept the page list). Default true. */
  writeSiteJson?: boolean;
};

export type WriteResult = {
  /** Files whose bytes changed, relative to the site folder. */
  written: string[];
  /** Page files on disk that site.json no longer lists. Reported, never deleted. */
  orphans: string[];
};

async function format(path: string, value: unknown): Promise<string> {
  const options = (await prettier.resolveConfig(path)) ?? {};
  return prettier.format(canonicalJson(value), { ...options, filepath: path });
}

function writeAtomic(path: string, contents: string) {
  const temp = join(path, "..", `.${basename(path)}.${randomBytes(6).toString("hex")}.tmp`);
  try {
    writeFileSync(temp, contents, { encoding: "utf8", flag: "wx" });
    renameSync(temp, path);
  } catch (error) {
    rmSync(temp, { force: true });
    throw error;
  }
}

/** Formats every file first (a formatter error leaves the folder untouched), then writes the
 * changed ones in order. The main file comes last in `files`. */
async function writeFiles(dir: string, files: Map<string, unknown>): Promise<WriteResult> {
  const formatted = new Map<string, string>();
  for (const [file, value] of files) formatted.set(file, await format(join(dir, file), value));

  mkdirSync(join(dir, "pages"), { recursive: true });
  const written: string[] = [];
  for (const [file, contents] of formatted) {
    const path = join(dir, file);
    if (existsSync(path) && readFileSync(path, "utf8") === contents) continue;
    writeAtomic(path, contents);
    written.push(file);
  }
  const orphans = readdirSync(join(dir, "pages"))
    .filter((name) => name.endsWith(".json") && !files.has(`pages/${name}`))
    .map((name) => `pages/${name}`)
    .sort();
  return { written, orphans };
}

/**
 * Validates (with the same checks as the loader) and writes one `pages/<id>.json` per page, then
 * `site.json` last, so an interrupted save never leaves site.json listing a page that does not
 * exist. Each file is replaced atomically; the save as a whole is not. Unchanged files are left
 * alone.
 */
export async function writeSite(
  dir: string,
  doc: SiteDocument,
  options: WriteOptions,
): Promise<WriteResult> {
  const { site, pages } = validateSite(dir, doc.site, doc.pages, options.sectionRegistry);
  const only = options.siteJsonOnly ? [] : options.onlyPages;
  const removed = options.removePages ?? [];
  // Page ids become file names: never trust a caller with them (security review P1-09 L1).
  const badIds = [...(options.onlyPages ?? []), ...removed].filter((id) => !SLUG.test(id));
  if (badIds.length > 0) {
    throw new DesignError(
      dir,
      badIds.map((id) => `pages: "${id}" is not a valid page id`),
    );
  }
  const listedAndRemoved = removed.filter((id) => site.pages.includes(id));
  if (listedAndRemoved.length > 0) {
    throw new DesignError(
      dir,
      listedAndRemoved.map((id) => `site.json: pages: "${id}" is listed but marked for removal`),
    );
  }
  const unknown = (only ?? []).filter((id) => !site.pages.includes(id));
  if (unknown.length > 0) {
    throw new DesignError(
      dir,
      unknown.map((id) => `pages/${id}.json: not listed in site.json`),
    );
  }
  const files = new Map<string, unknown>();
  for (const page of pages) {
    if (only === undefined || only.includes(page.id)) files.set(`pages/${page.id}.json`, page);
  }
  if (options.writeSiteJson !== false) files.set("site.json", site);
  const result = await writeFiles(dir, files);
  // site.json is written by now and no longer lists them.
  for (const id of removed) {
    const file = `pages/${id}.json`;
    if (existsSync(join(dir, file))) {
      rmSync(join(dir, file));
      result.written.push(file);
    }
  }
  // Pages left out on purpose are listed in site.json: they are not orphans.
  const orphans = result.orphans.filter(
    (file) => !removed.includes(file.slice(6, -5)) && !site.pages.includes(file.slice(6, -5)),
  );
  return { ...result, orphans };
}

/** Like writeSite for `templates/<name>/`, with its `catalog-seed.json` (before site.json). */
export async function writeTemplate(
  dir: string,
  doc: TemplateDocument,
  options: WriteOptions,
): Promise<WriteResult> {
  const { template, pages } = validateTemplate(
    dir,
    doc.template,
    doc.pages,
    options.sectionRegistry,
  );
  const seed = catalogSeed.safeParse(doc.catalogSeed);
  if (!seed.success) {
    throw new DesignError(
      dir,
      seed.error.issues.map(
        (issue) => `catalog-seed.json: ${[...issue.path].join(".") || "(file)"}: ${issue.message}`,
      ),
    );
  }
  const files = new Map<string, unknown>();
  for (const page of pages) files.set(`pages/${page.id}.json`, page);
  files.set("catalog-seed.json", seed.data);
  files.set("site.json", template);
  return writeFiles(dir, files);
}
