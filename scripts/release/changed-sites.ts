// The sites a branch push changed (demo workflow, plan §18.1): every `sites/<slug>/` folder that
// differs between the branch and main, from
//
//   git diff --name-only -z origin/main...HEAD -- sites/ | node scripts/release/changed-sites.ts
//
// Folder names come from an untrusted branch, so each one must be a valid slug, and only folders
// that still contain a site.json are built (a deleted site has no demo). Prints a JSON array.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SLUG } from "@alahillah/router/route";

/** The router serves demos at `<slug>.<preview domain>` and dev live sites at `live-<slug>`. */
export const RESERVED_PREFIX = "live-";
/**
 * Names on the preview domain that are, or may become, our own hosts (security review L5): the
 * dev router's `*.a-hillah.com/*` route would otherwise serve a demo there.
 */
export const RESERVED_SLUGS: readonly string[] = [
  "admin",
  "api",
  "app",
  "dev",
  "mail",
  "portal",
  "preview",
  "staging",
  "status",
  "studio",
  "www",
];

/** Throws for a slug that can't be a site on the preview domain. */
export function assertSiteSlug(slug: string): string {
  if (!SLUG.test(slug) || slug.length > 63)
    throw new Error(`invalid site folder: ${JSON.stringify(slug)}`);
  if (slug.startsWith(RESERVED_PREFIX)) {
    throw new Error(
      `site slugs must not start with "${RESERVED_PREFIX}" (reserved for live hosts)`,
    );
  }
  if (RESERVED_SLUGS.includes(slug)) throw new Error(`site slug "${slug}" is reserved`);
  return slug;
}
/** GitHub's matrix limit is 256 jobs; a push that changes more than this is a mistake. */
export const MAX_SITES = 20;

export function changedSites(nulSeparatedPaths: string, root: string): string[] {
  const slugs = new Set<string>();
  for (const path of nulSeparatedPaths.split("\0")) {
    const match = /^sites\/([^/]+)\//.exec(path);
    if (!match?.[1]) continue;
    const slug = assertSiteSlug(match[1]);
    if (existsSync(join(root, "sites", slug, "site.json"))) slugs.add(slug);
  }
  const sorted = [...slugs].sort();
  if (sorted.length > MAX_SITES) {
    throw new Error(`${sorted.length} sites changed; at most ${MAX_SITES} demos per push`);
  }
  return sorted;
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(changedSites(readFileSync(0, "utf8"), process.cwd())));
  } catch (error: unknown) {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
