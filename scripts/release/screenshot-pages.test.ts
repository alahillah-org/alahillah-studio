import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MAX_PAGES, pagesToShoot, shotName } from "./screenshot-pages.ts";

function site(...dirs: string[]) {
  const root = mkdtempSync(join(tmpdir(), "shots-"));
  for (const dir of dirs) {
    mkdirSync(join(root, dir), { recursive: true });
    writeFileSync(join(root, dir, "index.html"), "<html>");
  }
  return root;
}

describe("pagesToShoot", () => {
  it("lists each locale's pages, homes first, without not-found pages or other folders", () => {
    const root = site(
      "en",
      "ar",
      "en/about",
      "ar/services/abc",
      "en/404",
      "ar/404",
      "_next/static",
    );
    expect(pagesToShoot(root)).toEqual(["/ar/", "/en/", "/en/about/", "/ar/services/abc/"]);
  });

  it("stops at the page limit", () => {
    const dirs = Array.from(
      { length: MAX_PAGES + 5 },
      (_, i) => `en/p${String(i).padStart(2, "0")}`,
    );
    expect(pagesToShoot(site(...dirs))).toHaveLength(MAX_PAGES);
  });
});

describe("shotName", () => {
  it("is a flat, safe file name per page and width", () => {
    expect(shotName("/ar/services/abc/", 360)).toBe("ar-services-abc-360.png");
    expect(shotName("/en/", 1280)).toBe("en-1280.png");
  });
});
