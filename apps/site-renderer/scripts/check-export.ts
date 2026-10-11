// Post-build gate for a site export, run before anything is uploaded (P0-03; P1-10; P1-11).
//
//   SITE_SNAPSHOT_PATH=<snapshot.json> node scripts/check-export.ts <out-dir>
//
// Fails when:
// - a page the snapshot publishes (pages, service pages, each locale's 404 page), the sitemap or
//   robots.txt is missing;
// - an HTML file has the wrong lang/dir, or not exactly one <h1>;
// - a canonical, hreflang or og: URL is relative, on another host or on localhost, or hreflang
//   isn't reciprocal (the site's production host comes from the snapshot);
// - Next's built-in English-only 404 files are still present;
// - a source map or a symbolic link is in the export;
// - anything secret-looking (Supabase keys or URLs included), or the snapshot path, leaked.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseSnapshot, type Snapshot } from "@alahillah/engine";
import { directionOf, isLocale } from "@alahillah/i18n";
import { fileFor, publishedLocales, routesFor } from "../lib/routes.ts";
import { siteOrigin } from "../lib/seo.ts";

/** Built-in Next.js not-found output: English only, no lang/dir. The router never serves it. */
export const BUILTIN_NOT_FOUND = ["404.html", "404", "_not-found"];

const TEXT_FILE = /\.(html|txt|js|mjs|css|json|xml|svg|webmanifest)$/;

const LEAKS: [string, RegExp][] = [
  ["Supabase secret key", /sb_secret_/],
  ["Supabase publishable key", /sb_publishable_/],
  ["Supabase service role", /service_role/i],
  ["Supabase secret variable", /SUPABASE_SECRET/],
  ["Supabase project URL", /[a-z0-9]{20}\.supabase\.co/],
  ["JWT", /eyJhbGciOi/],
  ["private key block", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["Cloudflare API token", /\bcf[auk]t?_[A-Za-z0-9_-]{30,}/],
  ["GitHub token", /\b(gh[pousr]_|github_pat_)[A-Za-z0-9_]{20,}/],
  ["AWS or R2 access key variable", /AWS_SECRET_ACCESS_KEY|R2_[A-Z_]*SECRET/],
  ["Turnstile secret variable", /TURNSTILE_SECRET/],
  ["snapshot path variable", /SITE_SNAPSHOT_PATH/],
];

export type ExportReport = { problems: string[]; files: number; bytes: number };

/** The files a build of this snapshot must contain. */
export function expectedFiles(snapshot: Snapshot): string[] {
  return [
    ...publishedLocales(snapshot).flatMap((locale) => routesFor(snapshot, locale).map(fileFor)),
    "sitemap.xml",
    "robots.txt",
  ];
}

/** Every entry under `dir`; symbolic links are returned separately and never followed. */
function walk(dir: string, base = ""): { files: string[]; links: string[] } {
  const found = { files: [] as string[], links: [] as string[] };
  for (const entry of readdirSync(join(dir, base), { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) found.links.push(rel);
    else if (entry.isDirectory()) {
      const inner = walk(dir, rel);
      found.files.push(...inner.files);
      found.links.push(...inner.links);
    } else found.files.push(rel);
  }
  return found;
}

/** Attributes of every tag of a kind; names lower-cased (React writes hrefLang, fetchPriority). */
function tags(html: string, name: string): Record<string, string>[] {
  return [...html.matchAll(new RegExp(`<${name}\\b([^>]*)>`, "gi"))].map((match) =>
    Object.fromEntries(
      [...(match[1] ?? "").matchAll(/([A-Za-z:-]+)="([^"]*)"/g)].map((attr) => [
        (attr[1] ?? "").toLowerCase(),
        (attr[2] ?? "").replace(/&amp;/g, "&"),
      ]),
    ),
  );
}

/**
 * SEO links of the HTML pages. Every canonical, hreflang and og:url/og:image must be absolute on
 * the production host; hreflang must be reciprocal: when A names B, B names A.
 */
function checkSeo(pages: Map<string, string>, origin: string | null): string[] {
  const problems: string[] = [];
  const alternates = new Map<string, Map<string, string>>(); // page URL → hreflang → URL
  for (const [file, html] of pages) {
    const urls: [string, string][] = [];
    const own = new Map<string, string>();
    let canonical: string | null = null;
    for (const link of tags(html, "link")) {
      if (link["rel"] === "canonical" && link["href"]) {
        canonical = link["href"];
        urls.push(["canonical", link["href"]]);
      }
      if (link["rel"] === "alternate" && link["hreflang"] && link["href"]) {
        own.set(link["hreflang"], link["href"]);
        urls.push([`hreflang ${link["hreflang"]}`, link["href"]]);
      }
    }
    for (const meta of tags(html, "meta")) {
      if ((meta["property"] === "og:url" || meta["property"] === "og:image") && meta["content"]) {
        urls.push([meta["property"], meta["content"]]);
      }
    }
    for (const [label, url] of urls) {
      if (origin === null) problems.push(`${file}: ${label} without a production host`);
      else if (url !== origin && !url.startsWith(`${origin}/`)) {
        problems.push(`${file}: ${label} ${url} is not on ${origin}`);
      }
    }
    if (canonical !== null) alternates.set(canonical, own);
  }
  for (const [page, links] of alternates) {
    for (const [lang, target] of links) {
      if (lang === "x-default" || target === page) continue;
      const back = alternates.get(target);
      if (!back) problems.push(`hreflang ${lang} of ${page} points to ${target}, not a page here`);
      else if (![...back.values()].includes(page)) {
        problems.push(`hreflang isn't reciprocal: ${target} doesn't link back to ${page}`);
      }
    }
  }
  return problems;
}

export function checkExport(
  outDir: string,
  options: { required: string[]; snapshotPath?: string | undefined; origin?: string | null },
): ExportReport {
  const problems: string[] = [];
  if (!existsSync(outDir) || !statSync(outDir).isDirectory()) {
    return { problems: [`${outDir} is not a directory`], files: 0, bytes: 0 };
  }
  const { files, links } = walk(outDir);
  let bytes = 0;
  // A link could make the upload read a file outside the export (e.g. the runner's secrets).
  for (const link of links) problems.push(`${link}: symbolic links must not ship`);

  for (const required of options.required) {
    if (!files.includes(required)) problems.push(`missing ${required}`);
  }
  if (!files.some((f) => f.startsWith("_next/static/"))) problems.push("missing _next/static/");
  for (const name of BUILTIN_NOT_FOUND) {
    if (existsSync(join(outDir, name))) problems.push(`remove Next's built-in ${name}`);
  }

  const snapshotPath = options.snapshotPath ? resolve(options.snapshotPath) : null;
  const pages = new Map<string, string>();
  for (const file of files) {
    const full = join(outDir, file);
    bytes += statSync(full).size;
    if (file.endsWith(".map")) problems.push(`${file}: source maps must not ship`);
    if (!TEXT_FILE.test(file)) continue;
    const text = readFileSync(full, "utf8");

    if (file.endsWith(".html")) {
      const locale = file.split("/")[0] ?? "";
      const html = /<html\b[^>]*>/.exec(text)?.[0] ?? "";
      const dir = isLocale(locale) ? directionOf(locale) : null;
      if (dir && !(html.includes(`lang="${locale}"`) && html.includes(`dir="${dir}"`))) {
        problems.push(`${file}: expected <html lang="${locale}" dir="${dir}">, found ${html}`);
      }
      // One <h1> per page: a hidden Arabic hero must not leave the Arabic page without one.
      const headings = text.match(/<h1[\s>]/g)?.length ?? 0;
      if (dir && headings !== 1) problems.push(`${file}: expected one <h1>, found ${headings}`);
      if (/localhost|127\.0\.0\.1/.test(text)) problems.push(`${file}: names localhost`);
      if (dir) pages.set(file, text);
    }
    for (const [label, pattern] of LEAKS) {
      if (pattern.test(text)) problems.push(`${file}: contains a ${label}`);
    }
    if (snapshotPath && text.includes(snapshotPath)) {
      problems.push(`${file}: contains the snapshot file path`);
    }
  }
  if (options.origin !== undefined) problems.push(...checkSeo(pages, options.origin));
  return { problems, files: files.length, bytes };
}

function main(argv: string[]) {
  const outDir = argv[0];
  const snapshotPath = process.env.SITE_SNAPSHOT_PATH;
  if (!outDir || !snapshotPath) {
    console.error(
      "Usage: SITE_SNAPSHOT_PATH=<snapshot.json> node scripts/check-export.ts <out-dir>",
    );
    process.exit(2);
  }
  const snapshot = parseSnapshot(JSON.parse(readFileSync(snapshotPath, "utf8")));
  const report = checkExport(outDir, {
    required: expectedFiles(snapshot),
    snapshotPath,
    origin: siteOrigin(snapshot),
  });
  if (report.problems.length > 0) {
    console.error(`Export check failed:\n  ${report.problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`Export check passed: ${report.files} files, ${report.bytes} bytes.`);
}

if (import.meta.main) main(process.argv.slice(2));
