// Integration tests: the real Worker bundle in workerd (wrangler's createTestHarness), with
// local KV and R2. Hostile paths are sent over raw HTTP because fetch() would normalise them.
import { request as httpRequest } from "node:http";
import { fileURLToPath } from "node:url";
import { createTestHarness } from "wrangler";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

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

const server = createTestHarness({
  root: fileURLToPath(new URL("..", import.meta.url)),
  // The dev deployment forces noindex on everything (dev-deployment.test.ts); switch that off
  // here so live and demo behaviour can be tested.
  workers: [{ configPath: "./wrangler.jsonc", env: "dev", vars: { FORCE_NOINDEX: "false" } }],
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
