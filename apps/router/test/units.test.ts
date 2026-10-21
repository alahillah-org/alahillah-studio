// Unit tests for the router's pure modules. Behaviour through the real Worker is in router.test.ts.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { log } from "../src/log";
import { contentTypeFor } from "../src/content-type";
import {
  browserCacheControl,
  devForcesNoindex,
  formsApiOrigin,
  MAP_EMBED_ORIGIN,
  PAGE_CSP,
  PAGE_STYLE_HASH,
  siteCsp,
  TURNSTILE_ORIGIN,
  withSiteHeaders,
} from "../src/headers";
import { BUILT_IN_TEXT, builtInPage, PAGE_STYLE, type BuiltInPage } from "../src/pages";
import { resolvePath, safeSegment } from "../src/paths";
import {
  COOKIE_MAX_AGE_S,
  DEMO_COOKIE,
  hashPassword,
  isExpired,
  MIN_SECRET_LENGTH,
  parsePasswordHash,
  readCookie,
  safeReturnPath,
  setCookieHeader,
  signCookie,
  usableSecret,
  verifyCookie,
  verifyPassword,
} from "../src/demo";
import {
  normalizeHost,
  parsePointer,
  parseRoute,
  previousPrefix,
  releasePrefix,
  routeKey,
} from "../src/route";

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
    // "suspended" became a mode in P1-12; this case keeps testing an unknown one.
    ["an unknown mode", { ...valid, mode: "paused" }],
    ["a previous release that leaves the prefix", { ...valid, previous: "../r0" }],
    ["a previous release with a slash", { ...valid, previous: "r0/x" }],
    ["a previous release equal to the release", { ...valid, previous: valid.release }],
    ["a previous release that is not a string", { ...valid, previous: 1 }],
    ["an unknown default locale", { ...valid, defaultLocale: "fr" }],
    ["a missing field", { slug: "a", mode: "live" }],
  ])("rejects %s", (_label, value) => {
    expect(parseRoute(value)).toBeNull();
  });

  it("accepts a suspended pointer and a previous release (P1-12)", () => {
    expect(parseRoute({ ...valid, mode: "suspended" })?.mode).toBe("suspended");
    expect(parseRoute({ ...valid, previous: "20260930T120000Z-def5678-98-1" })).toEqual({
      ...valid,
      defaultLocale: "en",
      previous: "20260930T120000Z-def5678-98-1",
    });
  });

  it("refuses demo settings on a suspended pointer", () => {
    expect(
      parseRoute({ ...valid, mode: "suspended", expiresAt: "2999-01-01T00:00:00Z" }),
    ).toBeNull();
  });

  it.each([null, "text", 42, []])("rejects a non-object %j", (value) => {
    expect(parseRoute(value)).toBeNull();
  });

  it("builds the previous release's prefix only when the pointer names one", () => {
    const route = { ...valid, mode: "live" as const, defaultLocale: "en" as const };
    expect(previousPrefix(route)).toBeNull();
    expect(previousPrefix({ ...route, previous: "r0" })).toBe("sites/bright-clean/r0/");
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

describe("devForcesNoindex (ADR-0020)", () => {
  const listed = "www.alahillah.com, www.other.test";

  it("skips only the listed hosts", () => {
    expect(devForcesNoindex("www.alahillah.com", listed)).toBe(false);
    expect(devForcesNoindex("www.other.test", listed)).toBe(false);
  });

  it("forces every other host: preview, workers.dev and unlisted custom hostnames", () => {
    expect(devForcesNoindex("a-hillah.com", listed)).toBe(true);
    expect(devForcesNoindex("demo-x.a-hillah.com", listed)).toBe(true);
    expect(devForcesNoindex("alahillah-router-dev.alahillah-dev.workers.dev", listed)).toBe(true);
    expect(devForcesNoindex("alahillah.com", listed)).toBe(true);
    expect(devForcesNoindex("shop.alahillah.com", listed)).toBe(true);
  });

  it("forces every host when nothing is listed", () => {
    expect(devForcesNoindex("www.alahillah.com", undefined)).toBe(true);
    expect(devForcesNoindex("www.alahillah.com", "")).toBe(true);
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
    // Image variants live under the content hash of their original (P1-10).
    expect(browserCacheControl("_img/4bc9826f02675e348cb1/480.avif")).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(browserCacheControl("placeholders/hero.svg")).toBe("public, max-age=3600");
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

describe("demo password hashes (P0-04)", () => {
  it("verifies the right password and rejects a wrong one", async () => {
    const stored = parsePasswordHash(await hashPassword("open sesame", 10_000));
    if (!stored) throw new Error("hashPassword wrote an unparsable hash");
    expect(await verifyPassword("open sesame", stored)).toBe(true);
    expect(await verifyPassword("open sesame ", stored)).toBe(false);
    expect(await verifyPassword("", stored)).toBe(false);
  });

  it("uses a new random salt every time", async () => {
    const a = parsePasswordHash(await hashPassword("same", 10_000));
    const b = parsePasswordHash(await hashPassword("same", 10_000));
    expect(a?.salt).not.toBe(b?.salt);
  });

  it.each([
    ["not a string", 42],
    ["unknown scheme", "bcrypt$10$abc$def"],
    ["too many parts", "pbkdf2$100000$c2FsdA$aGFzaA$x"],
    ["above the workerd PBKDF2 limit", `pbkdf2$100001$c2FsdA$${"A".repeat(43)}`],
    ["too few iterations", `pbkdf2$1000$c2FsdA$${"A".repeat(43)}`],
    ["a hash of the wrong length", "pbkdf2$100000$c2FsdA$aGFzaA"],
    ["characters outside base64url", `pbkdf2$100000$c2Fs+A$${"A".repeat(43)}`],
  ])("rejects a stored hash with %s", (_case, value) => {
    expect(parsePasswordHash(value)).toBeNull();
  });
});

describe("demo cookies (P0-04)", () => {
  const scope = { host: "bright.a-hillah.com", slug: "bright", passwordSalt: "c2FsdA" };
  const now = Date.UTC(2026, 9, 1, 12);

  it("accepts its own cookie until it expires", async () => {
    const value = await signCookie("secret", scope, now);
    expect(await verifyCookie("secret", value, scope, now)).toBe(true);
    const lastSecond = now + (COOKIE_MAX_AGE_S - 1) * 1000;
    expect(await verifyCookie("secret", value, scope, lastSecond)).toBe(true);
    expect(await verifyCookie("secret", value, scope, now + COOKIE_MAX_AGE_S * 1000)).toBe(false);
  });

  it.each([
    ["another demo host", { ...scope, host: "other.a-hillah.com" }],
    ["another site", { ...scope, slug: "other" }],
    ["a changed password", { ...scope, passwordSalt: "bmV3" }],
  ])("refuses the cookie on %s", async (_case, other) => {
    const value = await signCookie("secret", scope, now);
    expect(await verifyCookie("secret", value, other, now)).toBe(false);
  });

  it("refuses a cookie signed with another secret, or edited by hand", async () => {
    const value = await signCookie("secret", scope, now);
    expect(await verifyCookie("other secret", value, scope, now)).toBe(false);
    const [expires, signature] = value.split(".");
    // A later expiry with the old signature must not pass.
    expect(await verifyCookie("secret", `${Number(expires) + 3600}.${signature}`, scope, now)).toBe(
      false,
    );
    for (const bad of ["", "abc", `${expires}.`, `${expires}.${signature}x`, `x.${signature}`]) {
      expect(await verifyCookie("secret", bad, scope, now)).toBe(false);
    }
  });

  it("reads the demo cookie among others, and writes a host-only secure cookie", () => {
    expect(readCookie(`a=1; ${DEMO_COOKIE}=v.al=ue; b=2`)).toBe("v.al=ue");
    expect(readCookie("a=1")).toBeNull();
    expect(readCookie(null)).toBeNull();
    const header = setCookieHeader("v");
    expect(header).toMatch(/^__Host-demo_auth=v; /);
    expect(header).toContain("HttpOnly");
    expect(header).toContain("Secure");
    expect(header).toContain("SameSite=Lax");
    expect(header).toContain("Path=/");
    expect(header).not.toContain("Domain");
  });

  it.each([
    ["/en/about/?x=1", "/en/about/?x=1"],
    ["//evil.example/", "/"],
    ["https://evil.example/", "/"],
    ["/\\evil.example", "/"],
    ["/\t/evil.example", "/"],
    ["/en/\r\nSet-Cookie: x=1", "/"],
    ["/ar/عن/", "/"],
    ["/ar/%D8%B9%D9%86/", "/ar/%D8%B9%D9%86/"],
    [null, "/"],
  ])("only returns to a same-site path (%s)", (value, expected) => {
    expect(safeReturnPath(value)).toBe(expected);
  });
});

describe("demo and redirect pointers (P0-04)", () => {
  const hash = `pbkdf2$100000$c2FsdA$${"A".repeat(43)}`;

  it("parses a demo's expiry and password", () => {
    const route = parseRoute({
      slug: "bright",
      release: "r1",
      mode: "demo",
      expiresAt: "2026-10-15T00:00:00Z",
      passwordHash: hash,
    });
    expect(route?.demo?.expiresAt).toBe(Date.UTC(2026, 9, 15));
    expect(route?.demo?.password?.stored).toBe(hash);
  });

  it.each([
    ["an expiry on a live site", { mode: "live", expiresAt: "2026-10-15T00:00:00Z" }],
    ["a password on a live site", { mode: "live", passwordHash: hash }],
    ["an unreadable expiry", { mode: "demo", expiresAt: "next week" }],
    ["an expiry that is only a number", { mode: "demo", expiresAt: "1" }],
    ["a date without a time zone", { mode: "demo", expiresAt: "2026-10-15" }],
    ["a date-time without a time zone", { mode: "demo", expiresAt: "2026-10-15T00:00:00" }],
    ["a numeric expiry", { mode: "demo", expiresAt: 1790000000000 }],
    ["an unsupported password hash", { mode: "demo", passwordHash: "plain-text" }],
  ])("rejects %s", (_case, extra) => {
    expect(parseRoute({ slug: "bright", release: "r1", ...extra })).toBeNull();
  });

  it("parses a redirect pointer, and only a clean one", () => {
    expect(parsePointer({ redirect: "www.example.ae" })).toEqual({
      kind: "redirect",
      to: "www.example.ae",
    });
    expect(parsePointer({ redirect: "www.example.ae", slug: "x" })).toBeNull();
    expect(parsePointer({ redirect: "https://www.example.ae/" })).toBeNull();
    expect(parsePointer({ redirect: "WWW.EXAMPLE.AE" })).toBeNull();
    expect(parsePointer({ slug: "bright", release: "r1", mode: "live" })).toMatchObject({
      kind: "site",
    });
  });
});

describe("demo expiry and secret (P0-04 review fixes)", () => {
  it("expires exactly at expiresAt, not a millisecond before", () => {
    const at = Date.UTC(2026, 9, 15);
    expect(isExpired(at, at - 1)).toBe(false);
    expect(isExpired(at, at)).toBe(true);
    expect(isExpired(at, at + 1)).toBe(true);
  });

  it("accepts an offset expiry and reads it in that offset", () => {
    const route = parseRoute({
      slug: "bright",
      release: "r1",
      mode: "demo",
      expiresAt: "2026-10-15T23:59:00+04:00",
    });
    expect(route?.demo?.expiresAt).toBe(Date.UTC(2026, 9, 15, 19, 59));
  });

  it("treats a short signing secret as missing (fail closed)", () => {
    expect(usableSecret(undefined)).toBeNull();
    expect(usableSecret("")).toBeNull();
    expect(usableSecret("x".repeat(MIN_SECRET_LENGTH - 1))).toBeNull();
    expect(usableSecret("x".repeat(MIN_SECRET_LENGTH))).toBe("x".repeat(MIN_SECRET_LENGTH));
  });
});

describe("security headers (P1-12)", () => {
  it("allows the built-in pages' stylesheet by its exact hash", () => {
    const hash = createHash("sha256").update(PAGE_STYLE).digest("base64");
    expect(PAGE_STYLE_HASH).toBe(`sha256-${hash}`);
    expect(PAGE_CSP).toContain(`style-src '${PAGE_STYLE_HASH}'`);
    expect(PAGE_CSP).toContain("default-src 'none'");
  });

  it("accepts only an https origin as the forms API", () => {
    expect(formsApiOrigin("https://api.alahillah.com")).toBe("https://api.alahillah.com");
    for (const bad of [
      undefined,
      "",
      "http://api.alahillah.com",
      "https://api.alahillah.com/",
      "https://api.alahillah.com/v1",
      "https://api.alahillah.com:8443",
      "https://user@api.alahillah.com",
      "not a url",
      "*",
    ]) {
      expect(formsApiOrigin(bad), String(bad)).toBeNull();
    }
  });

  it("puts the forms API in connect-src only, and blocks forms when it is missing", () => {
    const csp = siteCsp("https://api.alahillah.com");
    expect(csp).toContain("connect-src 'self' https://api.alahillah.com;");
    expect(csp.match(/api\.alahillah\.com/g)).toHaveLength(1);
    expect(siteCsp(null)).toContain("connect-src 'self';");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("blob:");
  });

  /**
   * Every external origin in the renderer's source is either allowed by the CSP for what the
   * code does with it, or a plain link. A new embed or script fails here until the CSP (and
   * docs/research/2026-10-11-P1-12-router-worker.md section 3) is updated.
   */
  it("covers every external origin the renderer and sections use", () => {
    const root = fileURLToPath(new URL("../../../", import.meta.url));
    const dirs = [
      "packages/sections/src",
      "packages/ui/src",
      "packages/modules/src",
      "packages/engine/src",
      "apps/site-renderer/app",
      "apps/site-renderer/lib",
    ];
    const found = new Set<string>();
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        // sample.ts is demo content: its URLs are the owner's links (navigations), like any
        // content URL, and never embeds.
        else if (
          /\.(ts|tsx)$/.test(entry.name) &&
          !/\.(test|spec)\.tsx?$/.test(entry.name) &&
          entry.name !== "sample.ts"
        ) {
          for (const match of readFileSync(full, "utf8").matchAll(/https:\/\/[a-z0-9.-]+/g)) {
            found.add(match[0]);
          }
        }
      }
    };
    for (const dir of dirs) walk(join(root, dir));

    const csp = siteCsp("https://api.alahillah.com");
    const allowed: Record<string, string[]> = {
      [TURNSTILE_ORIGIN]: ["script-src", "frame-src"],
      [MAP_EMBED_ORIGIN]: ["frame-src"],
      // The production forms API (core/context.ts default); demos use the dev one by var.
      "https://api.alahillah.com": ["connect-src"],
    };
    // Navigations and identifiers only: no CSP directive applies to them.
    const linksOnly = ["https://www.google.com", "https://wa.me", "https://schema.org"];
    for (const origin of found) {
      if (linksOnly.includes(origin)) continue;
      const directives = allowed[origin];
      expect(directives, `${origin} is not covered by the CSP`).toBeDefined();
      for (const directive of directives ?? []) {
        expect(csp).toMatch(new RegExp(`${directive} [^;]*${origin.replaceAll(".", "\\.")}`));
      }
    }
    expect(found).toContain(TURNSTILE_ORIGIN);
    expect(found).toContain(MAP_EMBED_ORIGIN);
  });
});

describe("structured logs (P1-12)", () => {
  it("prints one JSON line with the event and only the given site fields", () => {
    const lines: string[] = [];
    const spy = vi.spyOn(console, "warn").mockImplementation((line: string) => {
      lines.push(line);
    });
    log("warn", "unlock_rate_limited", { hostname: "demo.a-hillah.com" });
    spy.mockRestore();
    expect(lines.map((line) => JSON.parse(line))).toEqual([
      { event: "unlock_rate_limited", hostname: "demo.a-hillah.com" },
    ]);
  });
});
