// Build-time input. The site snapshot is read from the file named by SITE_SNAPSHOT_PATH when
// `next build` prerenders pages. It is never imported into client code and never fetched at run
// time (customer sites are static, CLAUDE.md rule 9). Only rendered values reach `out/`.
import "server-only";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseSnapshot, type Snapshot } from "./snapshot-schema";

let cached: Snapshot | undefined;

export function getSnapshot(): Snapshot {
  if (cached) return cached;
  const file = process.env.SITE_SNAPSHOT_PATH;
  if (!file) {
    throw new Error(
      "SITE_SNAPSHOT_PATH is not set. Point it at a site snapshot JSON file, " +
        "for example `pnpm --filter @alahillah/site-renderer build:sample`.",
    );
  }
  const json: unknown = JSON.parse(readFileSync(resolve(process.cwd(), file), "utf8"));
  cached = parseSnapshot(json);
  return cached;
}

/** Same pattern as the router's release check (apps/router/src/route.ts). */
const RELEASE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

/**
 * Release id stamped into every page as `<meta name="release">`, so a check can prove which
 * release a hostname serves. Set by the release workflow; absent in local builds.
 */
export function getReleaseId(): string | null {
  const id = process.env.SITE_RELEASE_ID;
  if (!id) return null;
  if (!RELEASE_ID.test(id)) throw new Error(`SITE_RELEASE_ID is not a valid release id: ${id}`);
  return id;
}
