// Which pages the screenshot check visits: every published page in each locale (`<locale>/…/index.html`
// in the export), not-found pages left out, at most MAX_PAGES so a large catalog stays quick.
import { readdirSync } from "node:fs";
import { relative, sep } from "node:path";

export const WIDTHS = [360, 1280] as const;
export const MAX_PAGES = 40;

export function pagesToShoot(siteDir: string): string[] {
  const pages: string[] = [];
  for (const entry of readdirSync(siteDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name !== "index.html") continue;
    const dir = relative(siteDir, entry.parentPath).split(sep).join("/");
    if (!/^(en|ar)(\/|$)/.test(dir) || /^(en|ar)\/404$/.test(dir)) continue;
    pages.push(`/${dir}/`);
  }
  // Locale home pages first, then the rest in a stable order.
  return pages
    .sort((a, b) => a.split("/").length - b.split("/").length || (a < b ? -1 : a > b ? 1 : 0))
    .slice(0, MAX_PAGES);
}

/** A file name for a page and width: `/ar/services/x/` at 360 → `ar-services-x-360.png`. */
export function shotName(path: string, width: number): string {
  // Hyphens only: Playwright turns other characters in snapshot names into "-" when it compares.
  const slug = path.replace(/^\/|\/$/g, "").replace(/[^A-Za-z0-9-]+/g, "-");
  return `${slug}-${width}.png`;
}
