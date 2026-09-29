import type { NextConfig } from "next";

// Customer sites are static files only: no server, no secrets (CLAUDE.md rule 9).
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  transpilePackages: ["@alahillah/i18n"],
};

export default nextConfig;
