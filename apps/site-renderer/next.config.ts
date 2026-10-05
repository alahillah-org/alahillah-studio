import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Turbopack needs a path relative to this file. Never set `experimental.extract`: the plugin's
// message extractor (and its @swc/core, @parcel/watcher) must stay unused in site builds.
const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

// Customer sites are static files only: no server, no secrets (CLAUDE.md rule 9).
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  transpilePackages: ["@alahillah/i18n"],
};

export default withNextIntl(nextConfig);
