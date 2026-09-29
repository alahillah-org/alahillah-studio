import type { NextConfig } from "next";

// The studio is a local-only tool (see CLAUDE.md). Never deploy it.
const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@alahillah/i18n"],
};

export default nextConfig;
