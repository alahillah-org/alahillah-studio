// Runs before `next build` (the `build` script): checks the snapshot, makes the image variants and
// writes what the pages read besides the snapshot. Fails the build, before Next starts, on an
// invalid snapshot, a route the renderer won't publish or a photo it can't use.
//
//   SITE_SNAPSHOT_PATH=<snapshot.json> [SITE_PHOTOS_DIR=<originals>] [SITE_IMAGE_CACHE_DIR=<dir>]
//     node scripts/prepare.ts
//
// Writes (all git-ignored, rewritten each build so one site's files never reach another's):
// - public/_img/…, public/placeholders/… (images/pipeline.ts);
// - public/favicon.svg (the theme's primary colour);
// - .generated/images.json (the manifest, tied to the snapshot by its hash).
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseSnapshot } from "@alahillah/engine";
import { readBuildConfig } from "../lib/build-config.ts";
import { buildImages } from "../lib/images/pipeline.ts";
import { rendererProblems } from "../lib/renderable.ts";

/** Kept in step with lib/snapshot.ts (which can't be imported here: it is server-only). */
const GENERATED_DIR = ".generated";
const IMAGES_FILE = join(GENERATED_DIR, "images.json");

/** A plain square in the theme's primary colour (a validated #RRGGBB) until sites get logos. */
function faviconSvg(color: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${color}"/></svg>\n`;
}

/**
 * Writes public/favicon.svg. public/ holds only build output (git-ignored), so on a fresh checkout
 * it exists only once an image was processed: a site without photos needs it created here.
 */
export function writeFavicon(publicDir: string, color: string): void {
  mkdirSync(publicDir, { recursive: true });
  writeFileSync(join(publicDir, "favicon.svg"), faviconSvg(color));
}

async function main() {
  const started = performance.now();
  const config = readBuildConfig(process.env, process.cwd());
  const text = readFileSync(config.snapshotPath, "utf8");
  const snapshot = parseSnapshot(JSON.parse(text));
  const problems = rendererProblems(snapshot);
  if (problems.length > 0) {
    throw new Error(`The snapshot can't be published:\n  ${problems.join("\n  ")}`);
  }
  const { made, ...manifest } = await buildImages({
    snapshot,
    photosDir: config.photosDir,
    cacheDir: config.imageCacheDir,
    publicDir: "public",
  });
  writeFavicon("public", snapshot.site.theme.values.primary);
  mkdirSync(GENERATED_DIR, { recursive: true });
  const snapshotSha256 = createHash("sha256").update(text, "utf8").digest("hex");
  writeFileSync(IMAGES_FILE, `${JSON.stringify({ ...manifest, snapshotSha256 }, null, 2)}\n`);
  console.log(
    JSON.stringify({
      slug: snapshot.site.slug,
      images: Object.keys(manifest.images).length,
      madeNow: made,
      forms: config.forms ? "on" : "off",
      seconds: Math.round((performance.now() - started) / 100) / 10,
    }),
  );
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
