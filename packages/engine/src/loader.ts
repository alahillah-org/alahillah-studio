// Loads a site or template folder (plan §11) and runs the load pipeline in memory, always in this
// order (ADR-0009, .claude/rules/sections.md):
//   1. Puck migrate() on each page's data;
//   2. file-format upgrades by schemaVersion;
//   3. section upgrades through the SectionRegistry (slots included);
//   4. validation (schemas, section props, modules, cross-file checks).
// It never writes: stored design files are never rewritten automatically.
import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { LOCALES } from "@alahillah/i18n";
import { describeModuleIssue, validateModules } from "@alahillah/modules";
import { z } from "zod";
import { canonicalJson } from "./canonical-json.ts";
import { puckMigrate } from "./puck-adapter.ts";
import { checkLocalizedText } from "./snapshot.ts";
import {
  catalogSeed,
  pageFile,
  SITE_SCHEMA_VERSION,
  siteFile,
  templateFile,
  type CatalogSeed,
  type PageFile,
  type SiteFile,
  type TemplateFile,
} from "./schemas.ts";
import { SLUG } from "./text.ts";
import {
  FILE_UPGRADES,
  type FileUpgrade,
  type Props,
  type RawDesign,
  type SectionRegistry,
  type UpgradeStep,
} from "./upgrades.ts";

/** Every problem found in a design, each prefixed with its file and path. */
export class DesignError extends Error {
  readonly dir: string;
  readonly problems: readonly string[];

  constructor(dir: string, problems: readonly string[]) {
    super(`${dir} is not a valid design:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.name = "DesignError";
    this.dir = dir;
    this.problems = problems;
  }
}

export type LoadOptions = {
  sectionRegistry: SectionRegistry;
  /** Defaults to the engine's own FILE_UPGRADES (tests pass their own). */
  fileUpgrades?: ReadonlyMap<number, FileUpgrade>;
  /** The schema version the pipeline upgrades to (tests pass their own). */
  targetVersion?: number;
};

export type LoadedSite = { site: SiteFile; pages: PageFile[]; upgrades: UpgradeStep[] };
export type LoadedTemplate = {
  template: TemplateFile;
  pages: PageFile[];
  catalogSeed: CatalogSeed | null;
  upgrades: UpgradeStep[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readJson(path: string, label: string, problems: string[]): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    problems.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
    return undefined;
  }
}

function issues(label: string, error: z.ZodError): string[] {
  return error.issues.map(
    (issue) => `${label}: ${[...issue.path].join(".") || "(file)"}: ${issue.message}`,
  );
}

/** Reads the main file and the pages it lists. Page ids are checked before they become paths. */
function readDesign(dir: string, mainFile: string, problems: string[]): RawDesign | null {
  const main = readJson(join(dir, mainFile), mainFile, problems);
  if (!isRecord(main)) {
    if (main !== undefined) problems.push(`${mainFile}: must be a JSON object`);
    return null;
  }
  const ids = main["pages"];
  if (
    !Array.isArray(ids) ||
    !ids.every((id): id is string => typeof id === "string" && SLUG.test(id))
  ) {
    problems.push(`${mainFile}: pages: must list page ids (lower-case words joined by hyphens)`);
    return null;
  }
  const pages: Record<string, unknown>[] = [];
  for (const id of ids) {
    const label = `pages/${id}.json`;
    const page = readJson(join(dir, "pages", `${id}.json`), label, problems);
    if (isRecord(page)) pages.push(page);
    else if (page !== undefined) problems.push(`${label}: must be a JSON object`);
  }
  return pages.length === ids.length ? { site: main, pages } : null;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function sectionId(props: Props): string {
  return typeof props["id"] === "string" ? props["id"] : "(no id)";
}

/** Step 1: Puck's own migration on each page's `puck` data. */
function migratePages(design: RawDesign, upgrades: UpgradeStep[], problems: string[]): RawDesign {
  const pages = design.pages.map((page) => {
    const file = `pages/${String(page["id"])}.json`;
    const puck = page["puck"];
    // migrate() assumes Puck's shape; anything else is left for validation to report.
    if (!isRecord(puck) || !isRecord(puck["root"]) || !Array.isArray(puck["content"])) return page;
    try {
      const migrated = puckMigrate(puck);
      if (canonicalJson(migrated) !== canonicalJson(puck)) {
        upgrades.push({ step: "puck-migrate", file });
      }
      return { ...page, puck: migrated };
    } catch (error) {
      problems.push(`${file}: puck: Puck migrate() failed: ${errorText(error)}`);
      return page;
    }
  });
  return { ...design, pages };
}

/** Step 2: file-format upgrades from the stored schemaVersion to the target. */
function upgradeFileFormat(
  design: RawDesign,
  fileUpgrades: ReadonlyMap<number, FileUpgrade>,
  target: number,
  mainFile: string,
  upgrades: UpgradeStep[],
  problems: string[],
): RawDesign | null {
  let current = design;
  let version = current.site["schemaVersion"];
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    problems.push(`${mainFile}: schemaVersion: must be a positive integer`);
    return null;
  }
  if (version > target) {
    problems.push(`${mainFile}: schemaVersion ${version} is newer than this engine (${target})`);
    return null;
  }
  while (version < target) {
    const step = fileUpgrades.get(version);
    if (!step) {
      problems.push(`${mainFile}: no file-format upgrade from schemaVersion ${version}`);
      return null;
    }
    current = step(current);
    upgrades.push({ step: "file-format", from: version, to: version + 1 });
    version += 1;
    current = { ...current, site: { ...current.site, schemaVersion: version } };
  }
  return current;
}

/** Step 3: section upgrades, one version at a time, depth-first through slots. */
function upgradeSections(
  content: unknown,
  registry: SectionRegistry,
  file: string,
  upgrades: UpgradeStep[],
  problems: string[],
): unknown {
  if (!Array.isArray(content)) return content;
  return content.map((section: unknown) => {
    if (!isRecord(section) || typeof section["type"] !== "string" || !isRecord(section["props"])) {
      return section; // reported by validation
    }
    const type = section["type"];
    let props: Props = section["props"];
    const target = registry.current(type);
    const id = sectionId(props);
    if (target === undefined) {
      if (!registry.allowUnknown) {
        problems.push(`${file}: section ${id}: unknown section type "${type}"`);
      }
    } else {
      let version = props["_v"];
      if (typeof version === "number" && version > target) {
        problems.push(
          `${file}: section ${id}: ${type} version ${version} is newer than this engine (${target})`,
        );
      }
      while (typeof version === "number" && Number.isInteger(version) && version < target) {
        let next: Props;
        try {
          next = registry.upgrade(type, version, props);
        } catch (error) {
          problems.push(`${file}: section ${id}: ${errorText(error)}`);
          break;
        }
        if (next["_v"] !== version + 1) {
          problems.push(
            `${file}: section ${id}: upgrade of ${type} from ${version} must set _v to ${version + 1}`,
          );
          break;
        }
        upgrades.push({
          step: "section",
          file,
          sectionId: id,
          type,
          from: version,
          to: version + 1,
        });
        props = next;
        version = version + 1;
      }
    }
    for (const slot of registry.slots(type)) {
      if (slot in props) {
        props = {
          ...props,
          [slot]: upgradeSections(props[slot], registry, file, upgrades, problems),
        };
      }
    }
    return { ...section, props };
  });
}

/** Each section's own props, through slots. */
function validateSections(
  content: readonly unknown[],
  registry: SectionRegistry,
  file: string,
  problems: string[],
) {
  for (const section of content) {
    if (!isRecord(section) || typeof section["type"] !== "string" || !isRecord(section["props"])) {
      continue;
    }
    const type = section["type"];
    const props = section["props"];
    if (registry.current(type) === undefined) continue;
    for (const problem of registry.validate(type, props)) {
      problems.push(`${file}: section ${sectionId(props)} (${type}): ${problem}`);
    }
    for (const slot of registry.slots(type)) {
      const nested = props[slot];
      if (Array.isArray(nested)) validateSections(nested, registry, file, problems);
    }
  }
}

type Kind = "site" | "template";
type Validated<K extends Kind> = {
  main: K extends "site" ? SiteFile : TemplateFile;
  pages: PageFile[];
};

/**
 * Step 4, shared with the writer: the main file and pages against their schemas, section props
 * against the registry, modules, the folder name, and cross-page checks. Pages are returned in
 * the order the main file lists them; pages it doesn't list, or lists but weren't given, are
 * problems.
 */
function validateDesign<K extends Kind>(
  kind: K,
  dir: string,
  main: unknown,
  rawPages: readonly unknown[],
  registry: SectionRegistry,
  problems: string[],
): Validated<K> | null {
  const pages = new Map<string, PageFile>();
  rawPages.forEach((raw, index) => {
    const label = isRecord(raw) && typeof raw["id"] === "string" ? raw["id"] : `#${index + 1}`;
    const file = `pages/${label}.json`;
    const parsed = pageFile.safeParse(raw);
    if (!parsed.success) {
      problems.push(...issues(file, parsed.error));
      return;
    }
    const page = parsed.data;
    if (page.puck.zones !== undefined && Object.keys(page.puck.zones).length > 0) {
      problems.push(`${file}: puck.zones: legacy zones are not supported; use slots`);
    }
    if (pages.has(page.id)) problems.push(`${file}: id: "${page.id}" is used by two pages`);
    problems.push(...checkLocalizedText(page, file));
    validateSections(page.puck.content, registry, file, problems);
    pages.set(page.id, page);
  });

  const parsed = (kind === "site" ? siteFile : templateFile).safeParse(main);
  if (!parsed.success) {
    problems.push(...issues("site.json", parsed.error));
    return null;
  }
  const doc = parsed.data;
  problems.push(...checkLocalizedText(doc.profile, "site.json: profile"));
  const name = "slug" in doc ? doc.slug : doc.template;
  if (basename(dir) !== name) {
    const field = kind === "site" ? "slug" : "template";
    problems.push(`site.json: ${field}: "${name}" must match its folder "${basename(dir)}"`);
  }
  for (const issue of validateModules(doc.modules)) {
    problems.push(`site.json: modules: ${describeModuleIssue(issue)}`);
  }
  const ordered: PageFile[] = [];
  for (const id of doc.pages) {
    const page = pages.get(id);
    if (page) ordered.push(page);
    else if (rawPages.length === pages.size) problems.push(`site.json: pages: "${id}" has no page`);
  }
  for (const id of pages.keys()) {
    if (!doc.pages.includes(id)) problems.push(`pages/${id}.json: not listed in site.json pages`);
  }
  checkSlugs(ordered, problems);
  return problems.length === 0 ? ({ main: doc, pages: ordered } as Validated<K>) : null;
}

/** Page slugs must be unique per locale. */
function checkSlugs(pages: readonly PageFile[], problems: string[]) {
  for (const locale of LOCALES) {
    const seen = new Map<string, string>();
    for (const page of pages) {
      const value = page.slug[locale];
      if (value === undefined) continue;
      const other = seen.get(value);
      if (other !== undefined) {
        problems.push(`pages/${page.id}.json: slug.${locale}: "${value}" is also used by ${other}`);
      }
      seen.set(value, page.id);
    }
  }
}

/** Validates a site the studio is about to write (no upgrades: it is already current). */
export function validateSite(
  dir: string,
  site: unknown,
  pages: readonly unknown[],
  sectionRegistry: SectionRegistry,
): { site: SiteFile; pages: PageFile[] } {
  const problems: string[] = [];
  const result = validateDesign("site", dir, site, pages, sectionRegistry, problems);
  if (!result) throw new DesignError(dir, problems);
  return { site: result.main, pages: result.pages };
}

/** Validates a template the studio is about to write ("Save as template"), like validateSite. */
export function validateTemplate(
  dir: string,
  template: unknown,
  pages: readonly unknown[],
  sectionRegistry: SectionRegistry,
): { template: TemplateFile; pages: PageFile[] } {
  const problems: string[] = [];
  const result = validateDesign("template", dir, template, pages, sectionRegistry, problems);
  if (!result) throw new DesignError(dir, problems);
  return { template: result.main, pages: result.pages };
}

function load<K extends Kind>(kind: K, dir: string, options: LoadOptions) {
  const problems: string[] = [];
  const upgrades: UpgradeStep[] = [];
  const read = readDesign(dir, "site.json", problems);
  if (!read) throw new DesignError(dir, problems);

  const migrated = migratePages(read, upgrades, problems);
  const upgraded = upgradeFileFormat(
    migrated,
    options.fileUpgrades ?? FILE_UPGRADES,
    options.targetVersion ?? SITE_SCHEMA_VERSION,
    "site.json",
    upgrades,
    problems,
  );
  if (!upgraded) throw new DesignError(dir, problems);

  const pages = upgraded.pages.map((page) => {
    const puck = page["puck"];
    if (!isRecord(puck)) return page;
    const file = `pages/${String(page["id"])}.json`;
    const content = upgradeSections(
      puck["content"],
      options.sectionRegistry,
      file,
      upgrades,
      problems,
    );
    return { ...page, puck: { ...puck, content } };
  });

  // The pipeline has brought schemaVersion to the target (SITE_SCHEMA_VERSION unless a test
  // injects its own upgrades), so the schema's literal is satisfied here rather than re-checked.
  const main = { ...upgraded.site, schemaVersion: SITE_SCHEMA_VERSION };
  const result = validateDesign(kind, dir, main, pages, options.sectionRegistry, problems);
  return { result, upgrades, problems };
}

/** Loads `sites/<slug>/`: site.json and its pages, upgraded in memory and validated. */
export function loadSite(dir: string, options: LoadOptions): LoadedSite {
  const { result, upgrades, problems } = load("site", dir, options);
  if (!result || problems.length > 0) throw new DesignError(dir, problems);
  return { site: result.main, pages: result.pages, upgrades };
}

/** Loads `templates/<name>/`: site.json, its pages and the optional catalog-seed.json. */
export function loadTemplate(dir: string, options: LoadOptions): LoadedTemplate {
  const { result, upgrades, problems } = load("template", dir, options);
  let seed: CatalogSeed | null = null;
  const seedPath = join(dir, "catalog-seed.json");
  if (existsSync(seedPath)) {
    const json = readJson(seedPath, "catalog-seed.json", problems);
    if (json !== undefined) {
      const parsed = catalogSeed.safeParse(json);
      if (parsed.success) seed = parsed.data;
      else problems.push(...issues("catalog-seed.json", parsed.error));
    }
  }
  if (!result || problems.length > 0) throw new DesignError(dir, problems);
  return { template: result.main, pages: result.pages, catalogSeed: seed, upgrades };
}
