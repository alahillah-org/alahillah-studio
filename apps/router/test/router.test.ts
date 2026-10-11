// Integration tests: the real Worker bundle in workerd (wrangler's createTestHarness), with
// local KV and R2. Hostile paths are sent over raw HTTP because fetch() would normalise them.
import { request as httpRequest } from "node:http";
import { fileURLToPath } from "node:url";
import { createTestHarness } from "wrangler";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COOKIE_MAX_AGE_S, hashPassword, parsePasswordHash, signCookie } from "../src/demo";
import { HSTS_DEMO, HSTS_LIVE, PAGE_CSP, SECURITY_HEADERS, siteCsp } from "../src/headers";

type TestEnv = {
  ROUTES: { put(key: string, value: string): Promise<void> };
  SITES: {
    put(
      key: string,
      value: string,
      options?: { httpMetadata?: { contentType: string } },
    ): Promise<unknown>;
  };
};

/** Test-only signing secret for demo cookies (the real one is a Worker secret). */
const DEMO_SECRET = "test-demo-cookie-secret-32-chars-minimum";
const DEMO_PASSWORD = "open sesame";
let demoHash = "";

const server = createTestHarness({
  root: fileURLToPath(new URL("..", import.meta.url)),
  // The dev deployment forces noindex on everything (dev-deployment.test.ts); switch that off
  // here so live and demo behaviour can be tested.
  workers: [
    {
      configPath: "./wrangler.jsonc",
      env: "dev",
      vars: { FORCE_NOINDEX: "false", DEMO_COOKIE_SECRET: DEMO_SECRET },
    },
  ],
});

const LIVE = "live.test";
const DEMO = "demo.test";
const BARE = "bare.test";
let origin: URL;

const pointer = (slug: string, release: string, mode: string, extra = {}) =>
  JSON.stringify({ slug, release, mode, ...extra });

beforeAll(async () => {
  ({ url: origin } = await server.listen());
  const env = await server.getWorker<TestEnv>().getEnv();
  await env.ROUTES.put(`host:${LIVE}`, pointer("bright", "r1", "live"));
  await env.ROUTES.put(`host:${DEMO}`, pointer("bright", "r1", "demo"));
  await env.ROUTES.put(
    `host:ar-first.test`,
    pointer("bright", "r1", "live", { defaultLocale: "ar" }),
  );
  await env.ROUTES.put(`host:${BARE}`, pointer("bare", "r1", "live"));
  // P0-04: canonical host, demo expiry and demo password.
  demoHash = await hashPassword(DEMO_PASSWORD, 10_000);
  await env.ROUTES.put("host:apex.test", JSON.stringify({ redirect: "www.apex.test" }));
  await env.ROUTES.put(
    "host:expired.test",
    pointer("bright", "r1", "demo", { expiresAt: "2020-01-01T00:00:00Z" }),
  );
  await env.ROUTES.put(
    "host:current.test",
    pointer("bright", "r1", "demo", { expiresAt: "2999-01-01T00:00:00Z" }),
  );
  await env.ROUTES.put(
    "host:live-expiry.test",
    pointer("bright", "r1", "live", { expiresAt: "2999-01-01T00:00:00Z" }),
  );
  for (const host of ["locked.test", "locked-too.test"]) {
    await env.ROUTES.put(
      `host:${host}`,
      pointer("bright", "r1", "demo", { passwordHash: demoHash }),
    );
  }
  await env.ROUTES.put("host:broken.test", "not json");
  await env.ROUTES.put("host:escape.test", pointer("../other", "r1", "live"));

  const site = (key: string, body: string, contentType = "application/octet-stream") =>
    env.SITES.put(`sites/bright/r1/${key}`, body, { httpMetadata: { contentType } });
  await site("en/index.html", '<html lang="en" dir="ltr">EN HOME r1</html>');
  await site("ar/index.html", '<html lang="ar" dir="rtl">AR HOME r1</html>');
  await site("en/about/index.html", "EN ABOUT r1");
  await site("ar/عن/index.html", "AR SLUG r1");
  await site("en/404/index.html", "EN NOT FOUND PAGE");
  await site("ar/404/index.html", "AR NOT FOUND PAGE");
  await site("en/index.txt", "1:rsc-payload");
  await site("en/__next.$d$locale.__PAGE__.txt", "1:segment");
  await site("_next/static/chunks/app.js", "console.log('r1');");
  await site("_next/static/css/app.css", "body{color:red}");
  await site("placeholders/hero.svg", "<svg xmlns='http://www.w3.org/2000/svg'/>");
  await site("files/range.txt", "0123456789");
  await site("files/range-unit.txt", "abcdefghij");
  await site("files/range-multi.txt", "abcdefghij");
  // Decoys that no request to the r1 hosts may ever reach.
  await env.SITES.put("sites/bright/r2/en/index.html", "DECOY OTHER RELEASE");
  await env.SITES.put("sites/other/r1/en/index.html", "DECOY OTHER SITE");
  await env.SITES.put("sites/bright/secret.txt", "DECOY SITE ROOT");
  await env.SITES.put("secret.txt", "DECOY BUCKET ROOT");
  await env.SITES.put("sites/bare/r1/en/index.html", "BARE HOME");
});

afterAll(() => server.close());

type FetchInit = NonNullable<Parameters<typeof server.fetch>[1]>;

const get = (host: string, path: string, init: FetchInit = {}) =>
  server.fetch(`http://${host}${path}`, { redirect: "manual", ...init });

/**
 * A different client address per unlock attempt, so the unlock rate limit (5 per minute per demo
 * host and IP, P1-12) only applies in the tests written for it.
 */
let clientNumber = 0;
const nextClientIp = () => `198.51.100.${(clientNumber++ % 250) + 1}`;

/** Requests `path` until the edge cache answers it (cache.put runs after the response). */
async function untilHit(host: string, path: string): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    const res = await get(host, path);
    await res.arrayBuffer();
    if (res.headers.get("X-Cache") === "HIT") return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`${host}${path} never reached the cache`);
}

/** Sends the path byte for byte, so the Worker sees exactly what an attacker would send. */
function raw(host: string, path: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      { host: origin.hostname, port: origin.port, path, method: "GET", headers: { host } },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk: string) => (body += chunk));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
      },
    );
    req.on("error", reject);
    req.end();
  });
}

describe("hostname lookup", () => {
  it("answers an unknown host with a bilingual 404 that is never indexed", async () => {
    const res = await get("unknown.test", "/en/");
    expect(res.status).toBe(404);
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    const body = await res.text();
    expect(body).toContain("Site not found");
    expect(body).toContain("الموقع غير موجود");
  });

  it.each(["broken.test", "escape.test"])(
    "answers a broken pointer (%s) with 503",
    async (host) => {
      const res = await get(host, "/en/");
      expect(res.status).toBe(503);
      expect(await res.text()).toContain("الموقع غير متاح");
    },
  );
});

describe("pages and redirects", () => {
  it("serves the English and Arabic home pages of the live release", async () => {
    const en = await get(LIVE, "/en/");
    expect(en.status).toBe(200);
    expect(await en.text()).toContain("EN HOME r1");
    const ar = await get(LIVE, "/ar/");
    expect(await ar.text()).toContain('dir="rtl"');
    expect(ar.headers.get("X-Release")).toBe("r1");
  });

  it("serves a page whose path is Arabic text", async () => {
    const res = await get(LIVE, "/ar/%D8%B9%D9%86/");
    expect(await res.text()).toBe("AR SLUG r1");
  });

  it("redirects / to the site's default locale, keeping the query", async () => {
    expect((await get(LIVE, "/")).headers.get("Location")).toBe("/en/");
    expect((await get(LIVE, "/?utm_source=x")).headers.get("Location")).toBe("/en/?utm_source=x");
    const ar = await get("ar-first.test", "/");
    expect(ar.status).toBe(302);
    expect(ar.headers.get("Location")).toBe("/ar/");
  });

  it("redirects a page path without its trailing slash, keeping the query", async () => {
    const res = await get(LIVE, "/en/about?ref=x");
    expect(res.status).toBe(308);
    expect(res.headers.get("Location")).toBe("/en/about/?ref=x");
  });

  it("answers HEAD without a body, with the length and 304 revalidation", async () => {
    const head = await get(LIVE, "/en/about/", { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(head.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(head.headers.get("Content-Length")).toBe(String("EN ABOUT r1".length));
    expect(await head.text()).toBe("");
    const etag = head.headers.get("ETag") ?? "";
    const again = await get(LIVE, "/en/about/", {
      method: "HEAD",
      headers: { "If-None-Match": etag },
    });
    expect(again.status).toBe(304);
  });

  it("refuses methods other than GET and HEAD", async () => {
    const post = await get(LIVE, "/en/", { method: "POST", body: "x" });
    expect(post.status).toBe(405);
    expect(post.headers.get("Allow")).toBe("GET, HEAD");
  });
});

describe("not found", () => {
  it("serves the release's 404 page for the request's locale, with status 404", async () => {
    const en = await get(LIVE, "/en/missing/");
    expect(en.status).toBe(404);
    expect(await en.text()).toBe("EN NOT FOUND PAGE");
    expect(en.headers.get("Cache-Control")).toBe("no-store");
    const ar = await get(LIVE, "/ar/missing/");
    expect(ar.status).toBe(404);
    expect(await ar.text()).toBe("AR NOT FOUND PAGE");
  });

  it("uses the default locale's 404 page outside a locale, and 404 for the page itself", async () => {
    const res = await get(LIVE, "/missing.png");
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("EN NOT FOUND PAGE");
    expect((await get(LIVE, "/en/404/")).status).toBe(404);
    expect((await get(LIVE, "/%65n/404/")).status).toBe(404);
  });

  it("ignores Range on a 404 page: the whole page, never a slice of it", async () => {
    const res = await get(LIVE, "/en/404/", { headers: { Range: "bytes=0-1" } });
    expect(res.status).toBe(404);
    expect(res.headers.has("Content-Range")).toBe(false);
    expect(await res.text()).toBe("EN NOT FOUND PAGE");
  });

  it("answers 404, not 503, for a path too long to be an R2 key", async () => {
    const res = await get(LIVE, `/en/${"a".repeat(1010)}.txt`);
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("EN NOT FOUND PAGE");
  });

  it("returns a real 404 for a missing RSC payload (Next.js treats it as a cache miss)", async () => {
    const res = await get(LIVE, "/en/about/index.txt");
    expect(res.status).toBe(404);
  });

  it("falls back to the built-in bilingual page when the release has none", async () => {
    const res = await get(BARE, "/en/missing/");
    expect(res.status).toBe(404);
    const body = await res.text();
    expect(body).toContain("Page not found");
    expect(body).toContain("الصفحة غير موجودة");
  });
});

describe("path traversal never leaves sites/<slug>/<release>/", () => {
  it("control: raw requests reach the site, and dot segments stay inside the release", async () => {
    expect(await raw(LIVE, "/en/")).toEqual({
      status: 200,
      body: expect.stringContaining("EN HOME r1"),
    });
    expect(await raw(LIVE, "/en/../ar/")).toEqual({
      status: 200,
      body: expect.stringContaining("AR HOME r1"),
    });
  });

  it.each([
    "/en/../../r2/en/",
    "/../r2/en/index.html",
    "/en/%2e%2e/%2e%2e/r2/en/",
    "/en/.%2e/.%2E/r2/en/",
    "/en/..%2f..%2fr2%2fen%2f",
    "/%2e%2e%2f%2e%2e%2fother%2fr1%2fen%2findex.html",
    "/..%2f..%2f..%2fsecret.txt",
    "/..%252f..%252fsecret.txt",
    "/en/%5c..%5c..%5cr2%5cen%5c",
    "/en\\..\\..\\r2\\en\\",
    "//other/r1/en/index.html",
    "/en/index.html%00.txt",
    "/%2e%2e/secret.txt",
    "/../../secret.txt",
  ])("%s", async (path) => {
    const res = await raw(LIVE, path);
    expect(res.status).toBe(404);
    expect(res.body).not.toContain("DECOY");
  });
});

describe("content types", () => {
  it.each([
    ["/en/", "text/html; charset=utf-8"],
    ["/_next/static/chunks/app.js", "text/javascript; charset=utf-8"],
    ["/_next/static/css/app.css", "text/css; charset=utf-8"],
    ["/placeholders/hero.svg", "image/svg+xml"],
    ["/en/index.txt", "text/plain; charset=utf-8"],
    ["/en/__next.$d$locale.__PAGE__.txt", "text/plain; charset=utf-8"],
  ])("%s is %s even when the upload stored octet-stream", async (path, type) => {
    const res = await get(LIVE, path);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe(type);
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
});

describe("demo and security headers", () => {
  it.each([
    ["/en/", 200],
    ["/en/missing/", 404],
    ["/", 302],
    ["/en/about", 308],
  ])("a demo answers %s (%i) with noindex", async (path, status) => {
    const res = await get(DEMO, path);
    expect(res.status).toBe(status);
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  });

  it("a live site is indexable and gets the security headers", async () => {
    const res = await get(LIVE, "/en/");
    expect(res.headers.has("X-Robots-Tag")).toBe(false);
    expect(res.headers.get("Strict-Transport-Security")).toBe("max-age=31536000");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
  });
});

describe("caching", () => {
  it("revalidates pages and keeps hashed assets for a year", async () => {
    expect((await get(LIVE, "/en/")).headers.get("Cache-Control")).toBe(
      "public, max-age=0, must-revalidate",
    );
    expect((await get(LIVE, "/_next/static/chunks/app.js")).headers.get("Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );
  });

  it("answers a matching If-None-Match with 304", async () => {
    const first = await get(LIVE, "/en/about/");
    const etag = first.headers.get("ETag");
    expect(etag).toBeTruthy();
    const second = await get(LIVE, "/en/about/", { headers: { "If-None-Match": etag ?? "" } });
    expect(second.status).toBe(304);
    expect(await second.text()).toBe("");
  });

  it("serves one byte range with 206, from R2 and from the cache", async () => {
    const miss = await get(LIVE, "/files/range.txt", { headers: { Range: "bytes=2-5" } });
    expect(miss.status).toBe(206);
    expect(miss.headers.get("Content-Range")).toBe("bytes 2-5/10");
    expect(await miss.text()).toBe("2345");
    await untilHit(LIVE, "/files/range.txt");
    const hit = await get(LIVE, "/files/range.txt", { headers: { Range: "bytes=-3" } });
    expect(hit.status).toBe(206);
    expect(hit.headers.get("X-Cache")).toBe("HIT");
    expect(await hit.text()).toBe("789");
  });

  it.each([
    ["items=0-1", "/files/range-unit.txt"],
    ["bytes=0-1,4-5", "/files/range-multi.txt"],
  ])(
    "ignores the range %s the same way on a miss and a hit (whole object, 200)",
    async (range, path) => {
      const miss = await get(LIVE, path, { headers: { Range: range } });
      expect(miss.headers.get("X-Cache")).toBe("MISS");
      expect(miss.status).toBe(200);
      expect(await miss.text()).toBe("abcdefghij");
      await untilHit(LIVE, path);
      const hit = await get(LIVE, path, { headers: { Range: range } });
      expect(hit.headers.get("X-Cache")).toBe("HIT");
      expect(hit.status).toBe(200);
      expect(await hit.text()).toBe("abcdefghij");
    },
  );

  it("serves a second request from the edge cache", async () => {
    await untilHit(LIVE, "/placeholders/hero.svg");
    const res = await get(LIVE, "/placeholders/hero.svg");
    expect(res.headers.get("X-Cache")).toBe("HIT");
  });

  it("serves the new release after a switch: the cache key includes the release", async () => {
    const env = await server.getWorker<TestEnv>().getEnv();
    const host = "switch.test";
    await env.ROUTES.put(`host:${host}`, pointer("bright", "r1", "live"));
    await env.SITES.put("sites/bright/r2/en/about/index.html", "EN ABOUT r2");
    await untilHit(host, "/en/about/"); // r1 is now in the edge cache
    expect(await (await get(host, "/en/about/")).text()).toBe("EN ABOUT r1");
    await env.ROUTES.put(`host:${host}`, pointer("bright", "r2", "live"));
    const res = await get(host, "/en/about/");
    expect(res.headers.get("X-Release")).toBe("r2");
    expect(await res.text()).toBe("EN ABOUT r2");
  });

  it("refuses a failed If-Match with 412, never cached by the browser", async () => {
    const res = await get(LIVE, "/_next/static/css/app.css", { headers: { "If-Match": '"nope"' } });
    expect(res.status).toBe(412);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  // Regression (security review M1): a rollback serves an older release. A browser that holds
  // the newer page sends its ETag and a newer date; it must get the rolled-back page, not 304.
  it.each(["MISS", "HIT"])(
    "a rollback reaches a browser that holds the newer page (%s)",
    async (cacheState) => {
      const env = await server.getWorker<TestEnv>().getEnv();
      const host = `rollback-${cacheState.toLowerCase()}.test`;
      const slug = `roll-${cacheState.toLowerCase()}`;
      await env.SITES.put(`sites/${slug}/r1/en/index.html`, "ROLL r1 (older)");
      await env.SITES.put(`sites/${slug}/r2/en/index.html`, "ROLL r2 (newer)");
      if (cacheState === "HIT") {
        await env.ROUTES.put(`host:${host}`, pointer(slug, "r1", "live"));
        await untilHit(host, "/en/");
      }
      await env.ROUTES.put(`host:${host}`, pointer(slug, "r2", "live"));
      const newer = await get(host, "/en/");
      expect(await newer.text()).toBe("ROLL r2 (newer)");
      expect(newer.headers.has("Last-Modified")).toBe(false);

      await env.ROUTES.put(`host:${host}`, pointer(slug, "r1", "live"));
      const res = await get(host, "/en/", {
        headers: {
          "If-None-Match": newer.headers.get("ETag") ?? "",
          "If-Modified-Since": new Date(Date.now() + 86_400_000).toUTCString(),
        },
      });
      expect(res.status).toBe(200);
      expect(res.headers.get("X-Cache")).toBe(cacheState);
      expect(await res.text()).toBe("ROLL r1 (older)");
    },
  );
});

describe("canonical host (P0-04)", () => {
  it("redirects the non-canonical host with 301 to the same path and query over HTTPS", async () => {
    const res = await get("apex.test", "/en/about/?utm=1");
    expect(res.status).toBe(301);
    expect(res.headers.get("Location")).toBe("https://www.apex.test/en/about/?utm=1");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=86400");
  });
});

describe("demo expiry (P0-04)", () => {
  it("answers an expired demo with a bilingual 410 that is never indexed", async () => {
    const res = await get("expired.test", "/ar/");
    expect(res.status).toBe(410);
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    const body = await res.text();
    expect(body).toContain("انتهت صلاحية المعاينة");
    expect(body).toContain("Preview expired");
    expect(body).toContain('<html lang="ar" dir="rtl">');
    expect(body).not.toContain("HOME r1");
  });

  it("serves a demo before its expiry, and keeps an unknown host at 404", async () => {
    const current = await get("current.test", "/en/");
    expect(current.status).toBe(200);
    expect(await current.text()).toContain("EN HOME r1");
    expect((await get("never-published.test", "/en/")).status).toBe(404);
  });

  it("treats an expiry on a live pointer as a broken pointer (503)", async () => {
    expect((await get("live-expiry.test", "/en/")).status).toBe(503);
  });
});

describe("demo password (P0-04)", () => {
  const unlock = (host: string, fields: Record<string, string>, origin: string | null) =>
    get(host, "/__demo/unlock", {
      method: "POST",
      body: new URLSearchParams(fields),
      headers: {
        "CF-Connecting-IP": nextClientIp(),
        ...(origin === null ? {} : { Origin: origin }),
      },
    });

  const cookieFrom = (res: { headers: { get(name: string): string | null } }): string => {
    const header = res.headers.get("Set-Cookie") ?? "";
    return header.split(";")[0] ?? "";
  };

  it("shows the bilingual password form instead of any page or asset", async () => {
    for (const path of ["/en/", "/ar/", "/_next/static/chunks/app.js"]) {
      const res = await get("locked.test", path);
      expect(res.status).toBe(200);
      expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
      expect(res.headers.get("Cache-Control")).toBe("no-store");
      const body = await res.text();
      expect(body).toContain('name="password"');
      expect(body).toContain("كلمة المرور");
      expect(body).not.toContain("HOME r1");
      expect(body).not.toContain("console.log");
    }
  });

  it("refuses a wrong password with 403 and sets no cookie", async () => {
    const res = await unlock(
      "locked.test",
      { password: "wrong", return_to: "/en/" },
      "http://locked.test",
    );
    expect(res.status).toBe(403);
    expect(res.headers.get("Set-Cookie")).toBeNull();
    expect(await res.text()).toContain('role="alert"');
  });

  it("unlocks with the right password: 303 back, then the site with the cookie", async () => {
    const res = await unlock(
      "locked.test",
      { password: DEMO_PASSWORD, return_to: "/en/about/" },
      "http://locked.test",
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe("/en/about/");
    const header = res.headers.get("Set-Cookie") ?? "";
    expect(header).toMatch(/^__Host-demo_auth=\d+\.[A-Za-z0-9_-]{43}; /);
    expect(header).toContain("HttpOnly");
    expect(header).not.toContain("Domain");

    const page = await get("locked.test", "/en/about/", { headers: { Cookie: cookieFrom(res) } });
    expect(page.status).toBe(200);
    expect(await page.text()).toBe("EN ABOUT r1");
    expect(page.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  });

  it("refuses an unlock without this host's Origin (cross-site form posts)", async () => {
    for (const origin of [null, "https://evil.example", "null"]) {
      const res = await unlock("locked.test", { password: DEMO_PASSWORD }, origin);
      expect(res.status).toBe(403);
      expect(res.headers.get("Set-Cookie")).toBeNull();
    }
  });

  it("never redirects off the site after unlocking", async () => {
    const res = await unlock(
      "locked.test",
      { password: DEMO_PASSWORD, return_to: "//evil.example/" },
      "http://locked.test",
    );
    expect(res.headers.get("Location")).toBe("/");
  });

  it("refuses a cookie from another demo, an edited cookie and an expired cookie", async () => {
    const res = await unlock("locked.test", { password: DEMO_PASSWORD }, "http://locked.test");
    const cookie = cookieFrom(res);
    const salt = parsePasswordHash(demoHash)?.salt ?? "";
    const old = await signCookie(
      DEMO_SECRET,
      { host: "locked.test", slug: "bright", passwordSalt: salt },
      Date.now() - (COOKIE_MAX_AGE_S + 60) * 1000,
    );
    for (const [host, value] of [
      ["locked-too.test", cookie],
      ["locked.test", `${cookie}x`],
      ["locked.test", `__Host-demo_auth=${old}`],
    ] as const) {
      const page = await get(host, "/en/", { headers: { Cookie: value } });
      expect(await page.text()).toContain('name="password"');
    }
  });

  it("answers HEAD on a locked demo without a body", async () => {
    const res = await get("locked.test", "/en/", { method: "HEAD" });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("");
  });

  it("has nothing to unlock on a site without a password, and refuses other POSTs", async () => {
    expect((await unlock(LIVE, { password: "x" }, `http://${LIVE}`)).status).toBe(404);
    expect((await get("locked.test", "/en/", { method: "POST" })).status).toBe(405);
  });
});

describe("demo gate review fixes (P0-04)", () => {
  const post = (host: string, body: string, origin = `http://${host}`) =>
    get(host, "/__demo/unlock", {
      method: "POST",
      body,
      headers: {
        Origin: origin,
        "Content-Type": "application/x-www-form-urlencoded",
        "CF-Connecting-IP": nextClientIp(),
      },
    });

  it("keeps the return path, and the page's language, after a wrong password", async () => {
    const res = await post("locked.test", "password=wrong&return_to=%2Far%2F");
    expect(res.status).toBe(403);
    const body = await res.text();
    expect(body).toContain('name="return_to" value="/ar/"');
    expect(body).toContain('<html lang="ar" dir="rtl">');
    expect(body).toContain('aria-invalid="true"');
  });

  it("refuses an unlock body larger than the form could ever be", async () => {
    const res = await post("locked.test", `password=${"x".repeat(5000)}`);
    expect(res.status).toBe(403);
    expect(res.headers.get("Set-Cookie")).toBeNull();
  });

  it("marks an unlocked demo's files private, so no shared cache keeps them", async () => {
    const unlocked = await post("locked.test", "password=open%20sesame");
    const cookie = (unlocked.headers.get("Set-Cookie") ?? "").split(";")[0] ?? "";
    const asset = await get("locked.test", "/_next/static/chunks/app.js", {
      headers: { Cookie: cookie },
    });
    expect(asset.status).toBe(200);
    expect(asset.headers.get("Cache-Control")).toBe("private, max-age=31536000, immutable");
    const live = await get(LIVE, "/_next/static/chunks/app.js");
    expect(live.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
  });

  it("answers HEAD on an expired demo and on a redirect without a body", async () => {
    const expired = await get("expired.test", "/en/", { method: "HEAD" });
    expect(expired.status).toBe(410);
    expect(await expired.text()).toBe("");
    const redirect = await get("apex.test", "/en/", { method: "HEAD" });
    expect(redirect.status).toBe(301);
    expect(await redirect.text()).toBe("");
    expect(redirect.headers.get("X-Release")).toBeNull();
  });
});

/** The forms API origin of the dev deployment these tests run (wrangler.jsonc env.dev). */
const DEV_FORMS_ORIGIN = "https://alahillah-api-dev.alahillah-dev.workers.dev";

describe("suspended sites (P1-12)", () => {
  it.each(["/en/", "/ar/about/", "/_next/static/chunks/app.js", "/"])(
    "answers %s with the neutral bilingual 503 page",
    async (path) => {
      const env = await server.getWorker<TestEnv>().getEnv();
      await env.ROUTES.put("host:suspended.test", pointer("bright", "r1", "suspended"));
      const res = await get("suspended.test", path);
      expect(res.status).toBe(503);
      expect(res.headers.get("Retry-After")).toBe("3600");
      expect(res.headers.get("Cache-Control")).toBe("no-store");
      expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
      expect(res.headers.get("Content-Security-Policy")).toBe(PAGE_CSP);
      const body = await res.text();
      expect(body).toContain("This website is currently unavailable.");
      expect(body).toContain("هذا الموقع غير متاح حاليًا.");
      expect(body).not.toContain("r1");
    },
  );

  it("puts the page's own language first", async () => {
    const env = await server.getWorker<TestEnv>().getEnv();
    await env.ROUTES.put("host:suspended.test", pointer("bright", "r1", "suspended"));
    expect(await (await get("suspended.test", "/ar/")).text()).toContain(
      '<html lang="ar" dir="rtl">',
    );
    expect(await (await get("suspended.test", "/en/")).text()).toContain(
      '<html lang="en" dir="ltr">',
    );
  });
});

describe("version skew: the previous release's build files (P1-12)", () => {
  const host = "skew.test";

  beforeAll(async () => {
    const env = await server.getWorker<TestEnv>().getEnv();
    await env.ROUTES.put(`host:${host}`, pointer("skew", "new", "live", { previous: "old" }));
    await env.SITES.put("sites/skew/new/en/index.html", "EN HOME new");
    await env.SITES.put("sites/skew/new/_next/static/chunks/new-abc.js", "NEW CHUNK");
    await env.SITES.put("sites/skew/old/_next/static/chunks/old-def.js", "OLD CHUNK");
    await env.SITES.put("sites/skew/old/en/only-old/index.html", "OLD PAGE");
    await env.SITES.put("sites/skew/old/en/index.txt", "OLD PAYLOAD");
    await env.SITES.put("sites/skew/old/_img/abc/hero.webp", "OLD IMAGE");
  });

  it("serves a build file that only the previous release has, with its own bytes", async () => {
    const res = await get(host, "/_next/static/chunks/old-def.js");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("OLD CHUNK");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(res.headers.get("X-Release")).toBe("new");
    expect(res.headers.get("X-Release-Fallback")).toBe("old");
  });

  it("serves the live release's file first", async () => {
    const res = await get(host, "/_next/static/chunks/new-abc.js");
    expect(await res.text()).toBe("NEW CHUNK");
    expect(res.headers.has("X-Release-Fallback")).toBe(false);
  });

  it("answers 404 for a build file in neither release, and keeps answering 404", async () => {
    for (let i = 0; i < 2; i++) {
      const res = await get(host, "/_next/static/chunks/nowhere.js");
      expect(res.status).toBe(404);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
    }
  });

  it.each(["/en/only-old/", "/en/index.txt", "/_img/abc/hero.webp"])(
    "never serves a page, payload or image of the previous release (%s)",
    async (path) => {
      const res = await get(host, path);
      expect(res.status).toBe(404);
      expect(await res.text()).not.toContain("OLD");
    },
  );

  it("has no fallback without a previous release", async () => {
    const env = await server.getWorker<TestEnv>().getEnv();
    await env.ROUTES.put("host:skew-none.test", pointer("skew", "new", "live"));
    const res = await get("skew-none.test", "/_next/static/chunks/old-def.js");
    expect(res.status).toBe(404);
  });
});

describe("rollback serves the old release at once (P1-12 acceptance criterion 3)", () => {
  it("serves release A, then B after a publish, then A again after a rollback", async () => {
    const env = await server.getWorker<TestEnv>().getEnv();
    const host = "rollback.test";
    await env.SITES.put("sites/roll/a/en/index.html", "HOME A");
    await env.SITES.put("sites/roll/b/en/index.html", "HOME B");
    await env.ROUTES.put(`host:${host}`, pointer("roll", "a", "live"));
    await untilHit(host, "/en/");

    await env.ROUTES.put(`host:${host}`, pointer("roll", "b", "live", { previous: "a" }));
    await untilHit(host, "/en/");
    const published = await get(host, "/en/");
    expect(published.headers.get("X-Release")).toBe("b");
    expect(await published.text()).toBe("HOME B");

    await env.ROUTES.put(`host:${host}`, pointer("roll", "a", "live", { previous: "b" }));
    const rolledBack = await get(host, "/en/");
    expect(rolledBack.headers.get("X-Release")).toBe("a");
    // Release A's copy is still in the edge cache under A's own key: right bytes, no purge.
    expect(rolledBack.headers.get("X-Cache")).toBe("HIT");
    expect(await rolledBack.text()).toBe("HOME A");
  });
});

describe("security headers (P1-12)", () => {
  const expectBaseline = (headers: { get(name: string): string | null }) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      expect(headers.get(name), name).toBe(value);
    }
  };

  it("sends the site CSP with the deployment's forms API on site files", async () => {
    for (const path of ["/en/", "/_next/static/chunks/app.js", "/en/missing/"]) {
      const res = await get(LIVE, path);
      expectBaseline(res.headers);
      expect(res.headers.get("Content-Security-Policy")).toBe(siteCsp(DEV_FORMS_ORIGIN));
      expect(res.headers.get("Strict-Transport-Security")).toBe(HSTS_LIVE);
    }
  });

  it("sends the strict page CSP on built-in pages and redirects", async () => {
    const responses = [
      await get("unknown.test", "/en/"),
      await get("expired.test", "/en/"),
      await get("locked.test", "/en/"),
      await get(BARE, "/ar/missing/"),
      await get(LIVE, "/"),
      await get("apex.test", "/en/"),
    ];
    for (const res of responses) {
      expectBaseline(res.headers);
      expect(res.headers.get("Content-Security-Policy")).toBe(PAGE_CSP);
    }
  });

  it("pins HTTPS for a year on sites and for a day on demos", async () => {
    expect((await get(LIVE, "/en/")).headers.get("Strict-Transport-Security")).toBe(HSTS_LIVE);
    expect((await get(DEMO, "/en/")).headers.get("Strict-Transport-Security")).toBe(HSTS_DEMO);
  });

  it("sends no X-Robots-Tag on the canonical-host redirect (it is neither demo nor page)", async () => {
    const res = await get("apex.test", "/en/");
    expect(res.status).toBe(301);
    expect(res.headers.has("X-Robots-Tag")).toBe(false);
  });
});

describe("demo unlock rate limit (P1-12)", () => {
  const attempt = (password: string, ip: string, host = "limited.test") =>
    get(host, "/__demo/unlock", {
      method: "POST",
      body: new URLSearchParams({ password, return_to: "/ar/" }),
      headers: { Origin: `http://${host}`, "CF-Connecting-IP": ip },
    });

  beforeAll(async () => {
    const env = await server.getWorker<TestEnv>().getEnv();
    for (const host of ["limited.test", "limited-other.test"]) {
      await env.ROUTES.put(
        `host:${host}`,
        pointer("bright", "r1", "demo", { passwordHash: demoHash }),
      );
    }
  });

  it("answers the 6th attempt in a minute with 429, even with the right password", async () => {
    const ip = "203.0.113.7";
    for (let i = 0; i < 5; i++) expect((await attempt("wrong", ip)).status).toBe(403);
    const limited = await attempt(DEMO_PASSWORD, ip);
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBe("60");
    expect(limited.headers.get("Set-Cookie")).toBeNull();
    expect(limited.headers.get("Cache-Control")).toBe("no-store");
    const body = await limited.text();
    expect(body).toContain("Too many attempts.");
    expect(body).toContain("عدد كبير جدًا من المحاولات.");
  });

  it("counts each client and each demo host on its own", async () => {
    const ip = "203.0.113.8";
    for (let i = 0; i < 5; i++) await attempt("wrong", ip);
    expect((await attempt("wrong", ip)).status).toBe(429);
    expect((await attempt("wrong", "203.0.113.9")).status).toBe(403);
    expect((await attempt("wrong", ip, "limited-other.test")).status).toBe(403);
  });
});
