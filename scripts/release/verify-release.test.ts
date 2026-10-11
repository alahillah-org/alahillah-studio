import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { ManifestEntry } from "./manifest.ts";
import { urlPath, verifyRelease } from "./verify-release.ts";

const RELEASE = "20261011T080000Z-0123456-1-1";
const entry = (path: string, body: string): ManifestEntry => ({
  path,
  size: body.length,
  sha256: createHash("sha256").update(body).digest("hex"),
});

/** A router that serves `files` (URL path → body) for one release. */
function router(files: Record<string, { body: string; status?: number; release?: string }>) {
  const seen: string[] = [];
  const fetchFn = async (url: string) => {
    const path = decodeURIComponent(new URL(url).pathname);
    seen.push(path);
    const file = files[path];
    if (!file) return new Response("not found", { status: 404, headers: { "X-Release": RELEASE } });
    return new Response(file.body, {
      status: file.status ?? 200,
      headers: { "X-Release": file.release ?? RELEASE },
    });
  };
  return { fetchFn, seen };
}

describe("urlPath", () => {
  it("maps index files to folder URLs and keeps other files", () => {
    expect(urlPath("en/index.html")).toBe("/en/");
    expect(urlPath("ar/about/index.html")).toBe("/ar/about/");
    expect(urlPath("_next/static/chunks/__next.$d$locale.txt")).toBe(
      "/_next/static/chunks/__next.$d$locale.txt",
    );
    expect(urlPath("robots.txt")).toBe("/robots.txt");
  });
});

describe("verifyRelease", () => {
  const manifest = [
    entry("en/index.html", "<html lang=en>"),
    entry("ar/index.html", "<html lang=ar dir=rtl>"),
    entry("en/404/index.html", "nf"),
    entry("_next/static/a.js", "js"),
  ];

  it("passes when every file is served byte for byte by the release", async () => {
    const { fetchFn, seen } = router({
      "/en/": { body: "<html lang=en>" },
      "/ar/": { body: "<html lang=ar dir=rtl>" },
      "/en/404/": { body: "nf", status: 404 },
      "/_next/static/a.js": { body: "js" },
    });
    await expect(
      verifyRelease({ fetch: fetchFn, host: "live-palm.a-hillah.com", release: RELEASE, manifest }),
    ).resolves.toEqual({ checked: 4, mismatches: [] });
    expect(seen.sort()).toEqual(["/_next/static/a.js", "/ar/", "/en/", "/en/404/"]);
  });

  it("reports changed bytes, another release, a missing file and a request that keeps failing", async () => {
    const { fetchFn } = router({
      "/en/": { body: "<html lang=en> changed" },
      "/ar/": { body: "<html lang=ar dir=rtl>", release: "older-1" },
      "/en/404/": { body: "nf", status: 404 },
    });
    let failures = 0;
    const flaky = async (url: string) => {
      if (url.endsWith("a.js")) {
        failures++;
        throw new Error("socket hang up");
      }
      return fetchFn(url);
    };
    const result = await verifyRelease({
      fetch: flaky,
      host: "live-palm.a-hillah.com",
      release: RELEASE,
      manifest,
    });
    expect(result.mismatches).toEqual([
      { path: "_next/static/a.js", reason: "request failed: socket hang up" },
      { path: "ar/index.html", reason: "X-Release older-1" },
      { path: "en/index.html", reason: "content differs (22 bytes)" },
    ]);
    expect(failures).toBe(3);
  });

  it("refuses a bad host or release before any request", async () => {
    const { fetchFn, seen } = router({});
    await expect(
      verifyRelease({ fetch: fetchFn, host: "evil.com/x", release: RELEASE, manifest }),
    ).rejects.toThrow("invalid host");
    await expect(
      verifyRelease({ fetch: fetchFn, host: "a.b.com", release: "../x", manifest }),
    ).rejects.toThrow("invalid release");
    expect(seen).toEqual([]);
  });
});
