// The library (P1-07): every template and site in the repository, joined with what Supabase knows
// (company name and status, whether the site is live). A design that doesn't load is still listed,
// with its problems, so a broken folder is visible rather than hidden.
import { DesignError, loadSite, loadTemplate, type SectionRegistry } from "@alahillah/engine/node";
import { WEBSITE_TYPES, type WebsiteType } from "@alahillah/modules";
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import type { ChangeHints } from "./git.ts";
import { isDesignName, type DesignKind } from "./paths.ts";

export type LibraryEntry = {
  kind: DesignKind;
  name: string;
  /** The design's own title or company name (from the files). */
  title: { en?: string; ar?: string };
  /** Template category; site status from site.json. */
  label: string;
  websiteType: WebsiteType | "custom";
  companyId: string | null;
  /** The first page in navigation order (the editor opens it), or null. */
  firstPage: string | null;
  change: "changed" | "new" | null;
  problems: string[];
};

/** The website type whose module preset matches exactly, or "custom" (plan §4). */
export function websiteTypeOf(
  modules: Record<string, { enabled: boolean }>,
): WebsiteType | "custom" {
  const enabled = Object.entries(modules)
    .filter(([, value]) => value.enabled)
    .map(([key]) => key)
    .sort()
    .join(",");
  for (const [type, preset] of Object.entries(WEBSITE_TYPES)) {
    if ([...preset.modules].sort().join(",") === enabled) return type as WebsiteType;
  }
  return "custom";
}

function folders(root: string, kind: DesignKind): string[] {
  const base = path.join(root, kind);
  if (!existsSync(base)) return [];
  // Dot folders are the studio's temporary build folders; anything not a slug is not a design.
  return readdirSync(base)
    .filter((name) => isDesignName(name) && statSync(path.join(base, name)).isDirectory())
    .sort();
}

export function readLibrary(
  root: string,
  sectionRegistry: SectionRegistry,
  hints: ChangeHints,
): LibraryEntry[] {
  const entries: LibraryEntry[] = [];
  for (const kind of ["templates", "sites"] as const) {
    for (const name of folders(root, kind)) {
      const dir = path.join(root, kind, name);
      const change = hints.get(`${kind}/${name}`) ?? null;
      try {
        if (kind === "templates") {
          const { template } = loadTemplate(dir, { sectionRegistry });
          entries.push({
            kind,
            name,
            title: template.title,
            label: template.category,
            websiteType: websiteTypeOf(template.modules),
            companyId: null,
            firstPage: template.pages[0] ?? null,
            change,
            problems: [],
          });
        } else {
          const { site } = loadSite(dir, { sectionRegistry });
          entries.push({
            kind,
            name,
            title: site.profile.name,
            label: site.status,
            websiteType: websiteTypeOf(site.modules),
            companyId: site.companyId,
            firstPage: site.pages[0] ?? null,
            change,
            problems: [],
          });
        }
      } catch (error) {
        entries.push({
          kind,
          name,
          title: { en: name },
          label: "invalid",
          websiteType: "custom",
          companyId: null,
          firstPage: null,
          change,
          problems: error instanceof DesignError ? [...error.problems] : [String(error)],
        });
      }
    }
  }
  return entries;
}
