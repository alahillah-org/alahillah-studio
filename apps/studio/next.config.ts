import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Turbopack needs a path relative to this file.
const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

// The studio is a local-only tool (see CLAUDE.md). Never deploy it.
const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@alahillah/i18n", "@alahillah/ui"],
};

export default withNextIntl(nextConfig);
