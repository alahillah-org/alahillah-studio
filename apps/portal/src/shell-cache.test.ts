import { describe, expect, it } from "vitest";
import { precacheList, serviceWorkerSource } from "../shell-cache";

describe("the service worker's shell list", () => {
  const files = precacheList(
    ["index.html", "assets/index-abc123.js", "assets/index-abc123.js.map", "assets/index-def.css"],
    ["manifest.webmanifest", "manifest.ar.webmanifest", "icons/icon-192.png", "_headers"],
  );

  it("holds the shell, the hashed build files, manifests and icons", () => {
    expect(files).toEqual([
      "/",
      "/assets/index-abc123.js",
      "/assets/index-def.css",
      "/icons/icon-192.png",
      "/index.html",
      "/manifest.ar.webmanifest",
      "/manifest.webmanifest",
    ]);
  });

  it("keeps only the Latin and Arabic font subsets (the others load on demand online)", () => {
    expect(
      precacheList(
        [
          "assets/inter-latin-wght-normal-a.woff2",
          "assets/inter-latin-ext-wght-normal-b.woff2",
          "assets/alexandria-arabic-wght-normal-c.woff2",
          "assets/inter-cyrillic-wght-normal-d.woff2",
          "assets/alexandria-vietnamese-wght-normal-e.woff2",
        ],
        [],
      ),
    ).toEqual([
      "/",
      "/assets/alexandria-arabic-wght-normal-c.woff2",
      "/assets/inter-latin-ext-wght-normal-b.woff2",
      "/assets/inter-latin-wght-normal-a.woff2",
    ]);
  });

  it("leaves out source maps, Cloudflare's _headers and the worker itself", () => {
    expect(files.some((file) => file.endsWith(".map") || file.includes("_headers"))).toBe(false);
    expect(precacheList(["sw.js"], [])).toEqual(["/"]);
  });
});

describe("the service worker", () => {
  const source = serviceWorkerSource(["/", "/index.html"]);

  it("names its cache after the file list, so every build is a new version", () => {
    expect(source).toMatch(/const CACHE = "portal-shell-[0-9a-f]{12}";/);
    expect(serviceWorkerSource(["/", "/a.js"])).not.toBe(source);
  });

  it("waits for the owner before taking over", () => {
    expect(source).not.toMatch(/install[\s\S]*skipWaiting\(\)[\s\S]*activate/);
    expect(source).toContain('event.data.type === "SKIP_WAITING"');
  });

  it("never handles another origin's requests (Supabase, the api Worker)", () => {
    expect(source).toContain("if (url.origin !== self.location.origin) return;");
    expect(source).not.toMatch(/supabase\.co|127\.0\.0\.1/);
  });
});
