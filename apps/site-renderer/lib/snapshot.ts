// Build-time input of a site release: the frozen snapshot (SITE_SNAPSHOT_PATH), validated with the
// engine's schema and the section registry, and the image manifest scripts/prepare.ts wrote for it.
// Read while `next build` prerenders pages; never imported into client code and never fetched at
// run time (customer sites are static, CLAUDE.md rule 9). Only rendered values reach `out/`.
import "server-only";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { parseSnapshot, type Snapshot } from "@alahillah/engine";
import { readBuildConfig, type BuildConfig } from "./build-config.ts";
import type { ImageManifest } from "./images/manifest.ts";
import { rendererProblems } from "./renderable.ts";

/** Written by scripts/prepare.ts next to the app; tied to one snapshot by its hash. */
export const GENERATED_DIR = ".generated";
export const IMAGES_FILE = `${GENERATED_DIR}/images.json`;

export type Build = { config: BuildConfig; snapshot: Snapshot; images: ImageManifest };

export function snapshotHash(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

let cached: Build | undefined;

export function getBuild(): Build {
  if (cached) return cached;
  const config = readBuildConfig(process.env, process.cwd());
  const text = readFileSync(config.snapshotPath, "utf8");
  const snapshot = parseSnapshot(JSON.parse(text));
  const problems = rendererProblems(snapshot);
  if (problems.length > 0) {
    throw new Error(`The snapshot can't be published:\n  ${problems.join("\n  ")}`);
  }
  if (!existsSync(IMAGES_FILE)) {
    throw new Error(
      `${IMAGES_FILE} is missing: run scripts/prepare.ts first (\`pnpm build\` does).`,
    );
  }
  const images = JSON.parse(readFileSync(IMAGES_FILE, "utf8")) as ImageManifest & {
    snapshotSha256?: string;
  };
  if (images.snapshotSha256 !== snapshotHash(text)) {
    throw new Error(`${IMAGES_FILE} was made for another snapshot: run scripts/prepare.ts again.`);
  }
  cached = { config, snapshot, images };
  return cached;
}
