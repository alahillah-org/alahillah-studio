import { readFile } from "node:fs/promises";
import path from "node:path";
import { PLACEHOLDER_NAMES } from "@alahillah/sections";

// Serves the template placeholder photos from @alahillah/sections (the site renderer copies them
// into each build instead, P1-10). Only known names: no path from the URL reaches the file system.
// Next runs the studio from apps/studio. (require.resolve can't be used: Turbopack turns it into a
// module id.)
const DIR = path.join(process.cwd(), "..", "..", "packages", "sections", "placeholders");

export function generateStaticParams() {
  return PLACEHOLDER_NAMES.map((name) => ({ name: `${name}.svg` }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const match = /^([a-z0-9-]+)\.svg$/.exec(name)?.[1];
  if (!match || !(PLACEHOLDER_NAMES as string[]).includes(match)) {
    return new Response("Not found", { status: 404 });
  }
  const svg = await readFile(path.join(DIR, `${match}.svg`));
  return new Response(svg, {
    headers: {
      "content-type": "image/svg+xml",
      "cache-control": "public, max-age=3600",
      // Standard headers for serving SVG: no sniffing, and nothing active inside it can run.
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
