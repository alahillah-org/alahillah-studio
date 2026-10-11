import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sampleSnapshot } from "../test/fixture.ts";
import { checkExport, expectedFiles } from "./check-export.ts";

const ORIGIN = "https://www.example.ae";
const REQUIRED = ["en/index.html", "en/404/index.html", "ar/index.html", "ar/404/index.html"];

let out: string;

function write(file: string, content: string) {
  const full = join(out, file);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

/** A page as React writes its head (attribute names such as hrefLang keep their case). */
function html(lang: string, dir: string, head = "") {
  return `<!DOCTYPE html><html lang="${lang}" dir="${dir}"><head><title>x</title>${head}</head><body><h1>x</h1></body></html>`;
}

const seo = (self: string, other: string) =>
  `<link rel="canonical" href="${ORIGIN}${self}"/>` +
  `<link rel="alternate" hrefLang="en" href="${ORIGIN}${self.startsWith("/en") ? self : other}"/>` +
  `<link rel="alternate" hrefLang="ar" href="${ORIGIN}${self.startsWith("/ar") ? self : other}"/>` +
  `<link rel="alternate" hrefLang="x-default" href="${ORIGIN}/en/"/>`;

beforeEach(() => {
  out = mkdtempSync(join(tmpdir(), "check-export-"));
  write("en/index.html", html("en", "ltr", seo("/en/", "/ar/")));
  write("en/404/index.html", html("en", "ltr"));
  write("ar/index.html", html("ar", "rtl", seo("/ar/", "/en/")));
  write("ar/404/index.html", html("ar", "rtl"));
  write("ar/index.txt", "1:payload");
  write("_next/static/chunks/a.js", "console.log(1)");
});

afterEach(() => rmSync(out, { recursive: true, force: true }));

const check = (snapshotPath?: string) =>
  checkExport(out, { required: REQUIRED, snapshotPath, origin: ORIGIN }).problems;

describe("checkExport", () => {
  it("passes a complete bilingual export and reports its size", () => {
    const report = checkExport(out, { required: REQUIRED, origin: ORIGIN });
    expect(report.problems).toEqual([]);
    expect(report.files).toBe(6);
    expect(report.bytes).toBeGreaterThan(0);
  });

  it("fails when an Arabic page is not rtl", () => {
    write("ar/about/index.html", html("ar", "ltr"));
    expect(check()).toEqual([expect.stringContaining("ar/about/index.html: expected")]);
  });

  it.each([
    ["no", '<html lang="ar" dir="rtl"><body><h2>x</h2></body></html>', 0],
    ["two", '<html lang="ar" dir="rtl"><body><h1>x</h1><h1 class="y">y</h1></body></html>', 2],
  ])("fails when a page has %s <h1>", (_label, page, count) => {
    write("ar/about/index.html", page);
    expect(check()).toEqual([`ar/about/index.html: expected one <h1>, found ${count}`]);
  });

  it("fails when a locale page or its 404 page is missing", () => {
    rmSync(join(out, "ar/404"), { recursive: true });
    expect(check()).toEqual(["missing ar/404/index.html"]);
  });

  it("fails while Next's built-in English 404 files are present", () => {
    write("404.html", "<html><body>This page could not be found.</body></html>");
    write("_not-found/index.html", "<html></html>");
    expect(check()).toEqual([
      "remove Next's built-in 404.html",
      "remove Next's built-in _not-found",
    ]);
  });

  it("fails on a symbolic link and never reads through it", () => {
    write("outside/secret.txt", "sb_secret_" + "x".repeat(30));
    symlinkSync(join(out, "outside/secret.txt"), join(out, "en/leak.txt"));
    rmSync(join(out, "outside"), { recursive: true }); // the link now dangles: reading it would throw
    expect(check()).toEqual(["en/leak.txt: symbolic links must not ship"]);
  });

  it("fails on source maps", () => {
    write("_next/static/chunks/a.js.map", "{}");
    expect(check()).toEqual(["_next/static/chunks/a.js.map: source maps must not ship"]);
  });

  it.each([
    ["sb_secret_" + "x".repeat(30), "Supabase secret key"],
    ["sb_publishable_" + "x".repeat(30), "Supabase publishable key"],
    ['{"role":"service_role"}', "Supabase service role"],
    ["SUPABASE_SECRET_KEY", "Supabase secret variable"],
    ["https://ulzacfzmhlvfbuttirsu.supabase.co/rest/v1", "Supabase project URL"],
    ["eyJhbGciOiJIUzI1NiJ9", "JWT"],
    ["cfat_" + "A".repeat(40), "Cloudflare API token"],
    ["github_pat_" + "a".repeat(30), "GitHub token"],
    ["TURNSTILE_SECRET_PREVIEW", "Turnstile secret variable"],
  ])("fails when a build file contains %j", (leak, label) => {
    write("_next/static/chunks/b.js", `const k = "${leak}";`);
    expect(check()).toEqual([`_next/static/chunks/b.js: contains a ${label}`]);
  });

  it("fails when the snapshot file path leaks into a page or payload", () => {
    const snapshotPath = join(out, "..", "snapshot.json");
    write("en/index.txt", `"path":"${snapshotPath}"`);
    expect(check(snapshotPath)).toEqual(["en/index.txt: contains the snapshot file path"]);
  });

  it("fails on a directory that does not exist", () => {
    expect(checkExport(join(out, "nope"), { required: REQUIRED }).problems).toHaveLength(1);
  });

  it("requires every page, service page, 404 page, the sitemap and robots.txt", () => {
    const required = expectedFiles(sampleSnapshot());
    expect(required).toHaveLength(12 + 10 + 2);
    expect(required).toEqual(
      expect.arrayContaining([
        "en/index.html",
        "ar/about/index.html",
        "ar/services/c1a2b3c4-d5e6-4f70-8a1b-2c3d4e5f6a70/index.html",
        "en/offers/index.html",
        "ar/404/index.html",
        "sitemap.xml",
        "robots.txt",
      ]),
    );
    // An Arabic page dropped from the build fails the gate.
    expect(required).not.toContain("ar/offers/index.html");
    expect(checkExport(out, { required }).problems).toContain("missing ar/about/index.html");
  });
});

describe("checkExport: SEO links", () => {
  it("fails on a relative, foreign or localhost canonical, hreflang or og: URL", () => {
    write(
      "en/about/index.html",
      html(
        "en",
        "ltr",
        '<link rel="canonical" href="/en/about/"/>' +
          '<link rel="alternate" hrefLang="ar" href="https://evil.example/ar/about/"/>' +
          '<meta property="og:image" content="http://localhost:3000/og.jpg"/>',
      ),
    );
    expect(check()).toEqual([
      "en/about/index.html: names localhost",
      `en/about/index.html: canonical /en/about/ is not on ${ORIGIN}`,
      `en/about/index.html: hreflang ar https://evil.example/ar/about/ is not on ${ORIGIN}`,
      `en/about/index.html: og:image http://localhost:3000/og.jpg is not on ${ORIGIN}`,
      `hreflang ar of /en/about/ points to https://evil.example/ar/about/, not a page here`,
    ]);
  });

  it("fails when hreflang isn't reciprocal", () => {
    // The Arabic home page no longer names the English one.
    write(
      "ar/index.html",
      html(
        "ar",
        "rtl",
        `<link rel="canonical" href="${ORIGIN}/ar/"/><link rel="alternate" hrefLang="ar" href="${ORIGIN}/ar/"/>`,
      ),
    );
    expect(check()).toEqual([
      `hreflang isn't reciprocal: ${ORIGIN}/ar/ doesn't link back to ${ORIGIN}/en/`,
    ]);
  });

  it("fails on SEO links in a build without a production host", () => {
    expect(checkExport(out, { required: REQUIRED, origin: null }).problems).toContain(
      "en/index.html: canonical without a production host",
    );
  });
});
