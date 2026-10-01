// Post-build gate for a site export, run before anything is uploaded (P0-03; reused by P1-11).
//
//   SITE_SNAPSHOT_PATH=<snapshot.json> node scripts/check-export.ts <out-dir>
//
// Fails when:
// - a page the snapshot publishes (or a locale's 404 page) is missing;
// - an HTML file has the wrong lang/dir, or not exactly one <h1>;
// - Next's built-in English-only 404 files are still present;
// - a source map or a symbolic link is in the export;
// - anything secret-looking, or the snapshot path, leaked into the output.
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { directionOf, isLocale } from "@alahillah/i18n";
import { publishedLocales, publishedPages } from "../lib/site.ts";
import { parseSnapshot, type Snapshot } from "../lib/snapshot-schema.ts";

/** Built-in Next.js not-found output: English only, no lang/dir. The router never serves it. */
export const BUILTIN_NOT_FOUND = ["404.html", "404", "_not-found"];

const TEXT_FILE = /\.(html|txt|js|mjs|css|json|xml|svg|webmanifest)$/;

const LEAKS: [string, RegExp][] = [
  ["Supabase secret key", /sb_secret_/],
  ["Supabase service role", /service_role/i],
  ["Supabase secret variable", /SUPABASE_SECRET/],
  ["JWT", /eyJhbGciOi/],
  ["private key block", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["Cloudflare API token", /\bcf[auk]t?_[A-Za-z0-9_-]{30,}/],
  ["GitHub token", /\b(gh[pousr]_|github_pat_)[A-Za-z0-9_]{20,}/],
  ["AWS or R2 access key variable", /AWS_SECRET_ACCESS_KEY|R2_[A-Z_]*SECRET/],
  ["snapshot path variable", /SITE_SNAPSHOT_PATH/],
];

export type ExportReport = { problems: string[]; files: number; bytes: number };

/** The HTML files a build of this snapshot must contain: every published page and 404 page. */
export function expectedFiles(snapshot: Snapshot): string[] {
  return publishedLocales(snapshot).flatMap((locale) => [
    ...publishedPages(snapshot, locale).map((page) =>
      page.path.length === 0
        ? `${locale}/index.html`
        : `${locale}/${page.path.join("/")}/index.html`,
    ),
    `${locale}/404/index.html`,
  ]);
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

export function checkExport(
  outDir: string,
  options: { required: string[]; snapshotPath?: string | undefined },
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
    }
    for (const [label, pattern] of LEAKS) {
      if (pattern.test(text)) problems.push(`${file}: contains a ${label}`);
    }
    if (snapshotPath && text.includes(snapshotPath)) {
      problems.push(`${file}: contains the snapshot file path`);
    }
  }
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
  const report = checkExport(outDir, { required: expectedFiles(snapshot), snapshotPath });
  if (report.problems.length > 0) {
    console.error(`Export check failed:\n  ${report.problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`Export check passed: ${report.files} files, ${report.bytes} bytes.`);
}

if (import.meta.main) main(process.argv.slice(2));
