// Unit tests for the router's pure modules. Behaviour through the real Worker is in router.test.ts.
import { describe, expect, it } from "vitest";
import { contentTypeFor } from "../src/content-type";
import { browserCacheControl, withSiteHeaders } from "../src/headers";
import { BUILT_IN_TEXT, builtInPage, type BuiltInPage } from "../src/pages";
import { resolvePath, safeSegment } from "../src/paths";
import { normalizeHost, parseRoute, releasePrefix, routeKey } from "../src/route";

describe("resolvePath", () => {
  it.each([
    ["/en/", "en/index.html"],
    ["/en/about/", "en/about/index.html"],
    ["/_next/static/chunks/a-1.js", "_next/static/chunks/a-1.js"],
    ["/en/__next.$d$locale.$oc$slug.__PAGE__.txt", "en/__next.$d$locale.$oc$slug.__PAGE__.txt"],
    ["/en/%24d.txt", "en/$d.txt"],
    ["/ar/%D8%B9%D9%86/", "ar/عن/index.html"],
    ["/.well-known/security.txt", ".well-known/security.txt"],
  ])("maps %s to the key %s", (path, key) => {
    expect(resolvePath(path)).toMatchObject({ kind: "file", key });
  });

  it("redirects / to the default locale and a page path to its trailing slash", () => {
    expect(resolvePath("/")).toEqual({ kind: "root" });
    expect(resolvePath("/en/about")).toEqual({ kind: "redirect", location: "/en/about/" });
  });

  it.each([
    "/en/..%2f..%2fother/",
    "/%2e%2e%2f%2e%2e%2fother%2fr1%2fen%2findex.html",
    "/en/%5c..%5cother/",
    "/en/a\\b/",
    "/en/index.html%00.txt",
    "/en/%0a/",
    "//evil.example/",
    "/en//about/",
    "/en/.env",
    "/en/.git/config",
    "/en/../x/",
    "/en/%2e%2e/x/",
    "/en/./x/",
    "/en/%E0%A4%A/",
    "/" + "a/".repeat(600),
  ])("rejects %s", (path) => {
    expect(resolvePath(path).kind).toBe("invalid");
  });

  it("never builds a key with an empty, dot or dot-dot segment", () => {
    for (const raw of ["", ".", "..", "%2e", "%2E%2e", ".%2E", "%2f", "%5C", "%00"]) {
      expect(safeSegment(raw)).toBeNull();
    }
  });
});

describe("parseRoute", () => {
  const valid = { slug: "bright-clean", release: "20261001T120000Z-abc1234-99-1", mode: "demo" };

  it("accepts a valid pointer and defaults the locale to English", () => {
    expect(parseRoute(valid)).toEqual({ ...valid, defaultLocale: "en" });
    expect(parseRoute({ ...valid, defaultLocale: "ar" })?.defaultLocale).toBe("ar");
  });

  it.each([
    ["a slug that leaves the prefix", { ...valid, slug: "../other" }],
    ["a slug with a slash", { ...valid, slug: "a/b" }],
    ["an upper-case slug", { ...valid, slug: "Bright" }],
    ["a release that leaves the prefix", { ...valid, release: "../r1" }],
    ["a release with a dot", { ...valid, release: "r1.." }],
    ["a release with a slash", { ...valid, release: "r1/x" }],
    ["an empty release", { ...valid, release: "" }],
    ["an unknown mode", { ...valid, mode: "suspended" }],
    ["an unknown default locale", { ...valid, defaultLocale: "fr" }],
    ["a missing field", { slug: "a", mode: "live" }],
  ])("rejects %s", (_label, value) => {
    expect(parseRoute(value)).toBeNull();
  });

  it.each([null, "text", 42, []])("rejects a non-object %j", (value) => {
    expect(parseRoute(value)).toBeNull();
  });

  it("builds the KV key and the R2 prefix", () => {
    expect(routeKey("Bright.Example.")).toBe("host:bright.example");
    expect(normalizeHost("a.workers.dev")).toBe("a.workers.dev");
    expect(releasePrefix({ ...valid, mode: "live", defaultLocale: "en" })).toBe(
      "sites/bright-clean/20261001T120000Z-abc1234-99-1/",
    );
  });
});

describe("contentTypeFor", () => {
  it.each([
    ["en/index.html", "text/html; charset=utf-8"],
    ["_next/static/chunks/a.js", "text/javascript; charset=utf-8"],
    ["_next/static/chunks/a.css", "text/css; charset=utf-8"],
    ["en/__next._tree.txt", "text/plain; charset=utf-8"],
    ["placeholders/hero.svg", "image/svg+xml"],
    ["fonts/a.WOFF2", "font/woff2"],
    ["site.webmanifest", "application/manifest+json"],
  ])("%s is %s", (key, type) => {
    expect(contentTypeFor(key, "application/octet-stream")).toBe(type);
  });

  it("uses the stored type only for unknown extensions, else octet-stream", () => {
    expect(contentTypeFor("a.unknown", "text/csv")).toBe("text/csv");
    expect(contentTypeFor("a.unknown")).toBe("application/octet-stream");
  });
});

describe("headers", () => {
  const route = { slug: "a", release: "r1", defaultLocale: "en" as const };

  it("adds noindex to demos, unknown hosts and broken routes, never to live sites", () => {
    expect(withSiteHeaders(new Headers(), { ...route, mode: "demo" }).get("X-Robots-Tag")).toBe(
      "noindex, nofollow",
    );
    expect(withSiteHeaders(new Headers(), null).get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(withSiteHeaders(new Headers(), { ...route, mode: "live" }).has("X-Robots-Tag")).toBe(
      false,
    );
  });

  it("adds the security headers and the release", () => {
    const headers = withSiteHeaders(new Headers(), { ...route, mode: "live" });
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(headers.get("Strict-Transport-Security")).toBe("max-age=31536000");
    expect(headers.get("X-Release")).toBe("r1");
  });

  it("caches hashed assets for a year and revalidates pages", () => {
    expect(browserCacheControl("_next/static/chunks/a.js")).toContain("immutable");
    expect(browserCacheControl("en/index.html")).toBe("public, max-age=0, must-revalidate");
    expect(browserCacheControl("en/index.txt")).toBe("public, max-age=0, must-revalidate");
  });
});

describe("builtInPage", () => {
  it("shows both languages, each with its own lang and dir, starting with the request's locale", () => {
    const html = builtInPage("notFound", "ar");
    expect(html).toContain('<html lang="ar" dir="rtl">');
    expect(html.indexOf('lang="ar" dir="rtl"><h1>')).toBeLessThan(html.indexOf('lang="en"'));
    expect(html).toContain("الصفحة غير موجودة");
    expect(html).toContain("Page not found");
  });

  const ARABIC = /[\u0600-\u06FF]/;
  it.each(Object.keys(BUILT_IN_TEXT) as BuiltInPage[])(
    "%s has real text in both languages",
    (page) => {
      const text = BUILT_IN_TEXT[page];
      for (const field of ["title", "body"] as const) {
        expect(text.en[field].trim()).not.toBe("");
        expect(text.en[field]).not.toMatch(ARABIC);
        expect(text.ar[field]).toMatch(ARABIC);
      }
      const html = builtInPage(page, "en");
      expect(html).toContain(`<section lang="ar" dir="rtl"><h1>${text.ar.title}</h1>`);
      expect(html).toContain(`<section lang="en" dir="ltr"><h1>${text.en.title}</h1>`);
    },
  );
});
