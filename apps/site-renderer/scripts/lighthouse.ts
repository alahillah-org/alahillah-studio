// Lighthouse (mobile) on the built sample site (P1-10 acceptance criterion 4; research note
// 2026-10-06-P1-10-images-lighthouse.md section B). Run after `pnpm build:sample`:
//
//   pnpm --filter @alahillah/site-renderer lighthouse
//   LIGHTHOUSE_PAGES=/en/,/ar/ pnpm --filter @alahillah/site-renderer lighthouse   (other pages)
//
// - Serves out/ brotli-compressed, as Cloudflare would (uncompressed costs about 13 points).
// - Lighthouse 13 with its default mobile settings, in Playwright's Chromium (CHROME via CDP).
// - Five runs per page, median per category (Lighthouse: twice as stable as one run).
// - Third parties (Turnstile, the forms api) are blocked: the test measures our own pages.
// - Prints one table row per page and fails when a median is below the minimum. Every run's JSON
//   report goes to lighthouse-report/ (uploaded by CI when the check fails).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { extname, join } from "node:path";
import { brotliCompressSync, constants } from "node:zlib";
import { resolveFile } from "@alahillah/config/playwright/static-server";
import { chromium } from "@playwright/test";
import lighthouse from "lighthouse";

export const MINIMUM = {
  performance: 90,
  accessibility: 95,
  "best-practices": 95,
  seo: 95,
} as const;
type Category = keyof typeof MINIMUM;
const CATEGORIES = Object.keys(MINIMUM) as Category[];

const SERVICE = "c1a2b3c4-d5e6-4f70-8a1b-2c3d4e5f6a70";
const SAMPLE_PAGES = [
  "/en/",
  "/ar/",
  `/en/services/${SERVICE}/`,
  `/ar/services/${SERVICE}/`,
  "/en/contact/",
  "/ar/contact/",
];
/** LIGHTHOUSE_PAGES="/en/,/ar/" measures another build, such as a template's demo (P1-15). */
function pagesFromEnv(value: string | undefined): string[] {
  if (value === undefined) return SAMPLE_PAGES;
  const pages = value.split(",").map((page) => page.trim());
  if (pages.length === 0 || pages.some((page) => !page.startsWith("/"))) {
    throw new Error(`LIGHTHOUSE_PAGES must be paths starting with "/", got "${value}"`);
  }
  return pages;
}
export const PAGES = pagesFromEnv(process.env["LIGHTHOUSE_PAGES"]);
const RUNS = Number(process.env["LIGHTHOUSE_RUNS"] ?? 5);
const PORT = 3220;
const DEBUG_PORT = 9223;
const REPORTS = "lighthouse-report";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".woff2": "font/woff2",
};
const COMPRESSIBLE = new Set([".html", ".js", ".css", ".json", ".txt", ".xml", ".svg"]);

/** The export served like the router serves it: compressed text, long-lived hashed assets. */
function serve(root: string): Server {
  const cache = new Map<string, Uint8Array>();
  return createServer((request, response) => {
    const file = resolveFile(root, request.url ?? "/");
    if (!file) {
      response.writeHead(404, { "content-type": TYPES[".txt"] }).end("Not found");
      return;
    }
    const type = TYPES[extname(file)] ?? "application/octet-stream";
    const headers: Record<string, string> = { "content-type": type };
    if (
      (request.url ?? "").startsWith("/_next/static/") ||
      (request.url ?? "").startsWith("/_img/")
    ) {
      headers["cache-control"] = "public, max-age=31536000, immutable";
    }
    let body: Uint8Array = readFileSync(file);
    if (
      COMPRESSIBLE.has(extname(file)) &&
      /\bbr\b/.test(request.headers["accept-encoding"] ?? "")
    ) {
      const compressed =
        cache.get(file) ??
        brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } });
      cache.set(file, compressed);
      body = compressed;
      headers["content-encoding"] = "br";
      headers["vary"] = "Accept-Encoding";
    }
    response.writeHead(200, headers).end(body);
  });
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

type Row = { page: string } & Record<Category, number> & { lcp: number; cls: number; tbt: number };

async function main() {
  const server = serve("out");
  await new Promise<void>((resolve) => server.listen(PORT, "127.0.0.1", resolve));
  const browser = await chromium.launch({
    args: [`--remote-debugging-port=${DEBUG_PORT}`],
  });
  mkdirSync(REPORTS, { recursive: true });
  const rows: Row[] = [];
  try {
    for (const page of PAGES) {
      const runs: (Record<Category, number> & { lcp: number; cls: number; tbt: number })[] = [];
      for (let run = 1; run <= RUNS; run += 1) {
        const result = await lighthouse(`http://127.0.0.1:${PORT}${page}`, {
          port: DEBUG_PORT,
          output: "json",
          logLevel: "error",
          onlyCategories: CATEGORIES,
          blockedUrlPatterns: ["*challenges.cloudflare.com*", "*api.example.test*"],
        });
        if (!result) throw new Error(`Lighthouse returned nothing for ${page}`);
        const { lhr } = result;
        const name = `${page.replaceAll("/", "_").replace(/^_|_$/g, "")}-${run}.json`;
        writeFileSync(join(REPORTS, name), JSON.stringify(lhr));
        const score = (id: Category) => Math.round((lhr.categories[id]?.score ?? 0) * 100);
        const metric = (id: string) => lhr.audits[id]?.numericValue ?? 0;
        runs.push({
          performance: score("performance"),
          accessibility: score("accessibility"),
          "best-practices": score("best-practices"),
          seo: score("seo"),
          lcp: Math.round(metric("largest-contentful-paint")),
          cls: Math.round(metric("cumulative-layout-shift") * 1000) / 1000,
          tbt: Math.round(metric("total-blocking-time")),
        });
      }
      const row = { page } as Row;
      for (const key of [...CATEGORIES, "lcp", "cls", "tbt"] as const) {
        row[key] = median(runs.map((entry) => entry[key]));
      }
      rows.push(row);
      console.log(
        `${page}: performance ${runs.map((entry) => entry.performance).join(", ")} (median ${row.performance})`,
      );
    }
  } finally {
    await browser.close();
    server.close();
  }

  console.log(
    `\nLighthouse ${RUNS} runs per page, mobile, medians (minimums: ${JSON.stringify(MINIMUM)})`,
  );
  console.table(rows);
  const failures = rows.flatMap((row) =>
    CATEGORIES.filter((id) => row[id] < MINIMUM[id]).map(
      (id) => `${row.page}: ${id} ${row[id]} is below ${MINIMUM[id]}`,
    ),
  );
  if (failures.length > 0) {
    console.error(`Lighthouse check failed:\n  ${failures.join("\n  ")}`);
    process.exit(1);
  }
  console.log("Lighthouse check passed.");
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.stack : String(error));
    process.exit(1);
  });
}
