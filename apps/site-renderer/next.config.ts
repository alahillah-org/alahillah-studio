import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Turbopack needs a path relative to this file. Never set `experimental.extract`: the plugin's
// message extractor (and its @swc/core, @parcel/watcher) must stay unused in site builds.
const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

/** The default pair (FONT_PAIRS in @alahillah/engine), for `next typegen` without a snapshot. */
const DEFAULT_FONT_PAIR = "alexandria-noto-kufi";

/**
 * The snapshot theme's font pair. Only that pair's files are built into the site (research note
 * P1-03 fonts): the layout imports "@site/fonts.css", aliased here to
 * "@alahillah/ui/fonts/<pair>.css". The snapshot itself is validated by the build (lib/snapshot.ts);
 * this only needs the id, checked against the pair files that exist.
 */
function fontPair(): string {
  const file = process.env["SITE_SNAPSHOT_PATH"];
  if (!file) return DEFAULT_FONT_PAIR;
  const snapshot: unknown = JSON.parse(readFileSync(resolve(process.cwd(), file), "utf8"));
  const pair = (snapshot as { site?: { theme?: { values?: { fontPair?: unknown } } } }).site?.theme
    ?.values?.fontPair;
  if (
    typeof pair !== "string" ||
    !/^[a-z0-9-]+$/.test(pair) ||
    !existsSync(resolve(process.cwd(), `../../packages/ui/fonts/${pair}.css`))
  ) {
    throw new Error(`The snapshot's theme names an unknown font pair: ${String(pair)}`);
  }
  return pair;
}

const pair = fontPair();

// Customer sites are static files only: no server, no secrets (CLAUDE.md rule 9).
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  // Never ship source maps (scripts/check-export.ts fails on them).
  productionBrowserSourceMaps: false,
  turbopack: {
    // A bare package specifier (absolute paths don't resolve; research note P1-10 Next.js §8).
    resolveAlias: {
      "@site/fonts.css": `@alahillah/ui/fonts/${pair}.css`,
      "@site/font-preload": `@alahillah/ui/fonts/${pair}.preload`,
    },
  },
};

export default withNextIntl(nextConfig);
