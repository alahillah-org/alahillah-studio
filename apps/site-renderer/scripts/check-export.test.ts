import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseSnapshot } from "../lib/snapshot-schema";
import { checkExport, expectedFiles } from "./check-export";

const REQUIRED = ["en/index.html", "en/404/index.html", "ar/index.html", "ar/404/index.html"];

let out: string;

function write(file: string, content: string) {
  const full = join(out, file);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

const html = (lang: string, dir: string) =>
  `<!DOCTYPE html><html lang="${lang}" dir="${dir}"><head><title>x</title></head><body><h1>x</h1></body></html>`;

beforeEach(() => {
  out = mkdtempSync(join(tmpdir(), "check-export-"));
  write("en/index.html", html("en", "ltr"));
  write("en/404/index.html", html("en", "ltr"));
  write("ar/index.html", html("ar", "rtl"));
  write("ar/404/index.html", html("ar", "rtl"));
  write("ar/index.txt", "1:payload");
  write("_next/static/chunks/a.js", "console.log(1)");
});

afterEach(() => rmSync(out, { recursive: true, force: true }));

const check = (snapshotPath?: string) =>
  checkExport(out, { required: REQUIRED, snapshotPath }).problems;

describe("checkExport", () => {
  it("passes a complete bilingual export and reports its size", () => {
    const report = checkExport(out, { required: REQUIRED });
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
    ['{"role":"service_role"}', "Supabase service role"],
    ["SUPABASE_SECRET_KEY", "Supabase secret variable"],
    ["cfat_" + "A".repeat(40), "Cloudflare API token"],
    ["github_pat_" + "a".repeat(30), "GitHub token"],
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

  it("requires every page the snapshot publishes, so a dropped Arabic page fails the gate", () => {
    const snapshot = parseSnapshot(
      JSON.parse(
        readFileSync(new URL("../fixtures/sample-snapshot.json", import.meta.url), "utf8"),
      ),
    );
    const required = expectedFiles(snapshot);
    expect(required).toEqual([
      "en/index.html",
      "en/about/index.html",
      "en/404/index.html",
      "ar/index.html",
      "ar/about/index.html",
      "ar/404/index.html",
    ]);
    write("en/about/index.html", html("en", "ltr"));
    expect(checkExport(out, { required }).problems).toEqual(["missing ar/about/index.html"]);
  });
});
