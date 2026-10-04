import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { localizeSections, localizeServices } from "../lib/site.ts";
import {
  buildSnapshot,
  ENGINE_VERSION,
  parseCatalogFile,
  readDesign,
  type CatalogFile,
} from "./build-snapshot.ts";

const SITE_DIR = fileURLToPath(new URL("../../../sites/p0-05-test", import.meta.url));

function catalog(overrides: Partial<CatalogFile> = {}): CatalogFile {
  return {
    catalogFormat: 1,
    slug: "p0-05-test",
    services: [
      { id: "22222222-2222-4222-8222-222222222222", name: { en: "Beard trim" }, sort: 2 },
      {
        id: "33333333-3333-4333-8333-333333333333",
        name: { en: "Haircut", ar: "قص الشعر" },
        sort: 1,
      },
    ],
    ...overrides,
  };
}

describe("buildSnapshot", () => {
  it("combines the test site's design with the catalog into a valid snapshot", () => {
    const snapshot = buildSnapshot(readDesign(SITE_DIR), catalog());
    expect(snapshot.engineVersion).toBe(ENGINE_VERSION);
    expect(snapshot.site.slug).toBe("p0-05-test");
    expect(snapshot.pages.map((p) => p.id)).toEqual(["home"]);
    expect(snapshot.catalog?.services).toHaveLength(2);
  });

  it("renders the services grid per locale: sorted, and hidden where a name is missing", () => {
    const snapshot = buildSnapshot(readDesign(SITE_DIR), catalog());
    const home = snapshot.pages[0];
    if (!home) throw new Error("no home page");
    const grid = (locale: "en" | "ar") =>
      localizeSections(home, locale, snapshot.catalog).find((s) => s.type === "ServicesGrid");
    expect(grid("en")).toMatchObject({
      heading: "Our services",
      services: [{ name: "Haircut" }, { name: "Beard trim" }],
    });
    // No Arabic name for "Beard trim": hidden on the Arabic page, never shown in English.
    expect(grid("ar")).toMatchObject({ heading: "خدماتنا", services: [{ name: "قص الشعر" }] });
  });

  it("hides the grid in a locale with no named service", () => {
    const snapshot = buildSnapshot(
      readDesign(SITE_DIR),
      catalog({
        services: [
          {
            id: "22222222-2222-4222-8222-222222222222",
            name: { en: "Beard trim", ar: "  " },
            sort: 1,
          },
        ],
      }),
    );
    expect(localizeServices(snapshot.catalog, "ar")).toEqual([]);
    const home = snapshot.pages[0];
    if (!home) throw new Error("no home page");
    expect(localizeSections(home, "ar", snapshot.catalog).map((s) => s.type)).toEqual([
      "Hero",
      "TextBlock",
    ]);
  });

  it("refuses a catalog for another site", () => {
    expect(() => buildSnapshot(readDesign(SITE_DIR), catalog({ slug: "other-site" }))).toThrow(
      /catalog is for "other-site"/,
    );
  });
});

describe("parseCatalogFile", () => {
  it("ignores fields added by newer tooling (the live commit may be months older)", () => {
    const parsed = parseCatalogFile({ ...catalog(), siteId: "x", products: [], futureField: 1 });
    expect(parsed).toEqual(catalog());
  });

  it("refuses another catalog format", () => {
    expect(() => parseCatalogFile({ ...catalog(), catalogFormat: 2 })).toThrow();
  });
});

describe("readDesign", () => {
  function scratchSite(folder: string, site: object, pages: Record<string, object>) {
    const dir = join(mkdtempSync(join(tmpdir(), "p0-05-design-")), folder);
    mkdirSync(join(dir, "pages"), { recursive: true });
    writeFileSync(join(dir, "site.json"), JSON.stringify(site));
    for (const [id, page] of Object.entries(pages)) {
      writeFileSync(join(dir, "pages", `${id}.json`), JSON.stringify(page));
    }
    return dir;
  }

  const site = {
    schemaVersion: 1,
    slug: "demo-site",
    profile: { name: { en: "Demo" } },
    locales: { default: "en", en: { status: "ready" }, ar: { status: "draft", reviewed: false } },
    pages: ["home"],
  };

  it("refuses a site.json whose slug does not match its folder", () => {
    const dir = scratchSite("another-folder", site, { home: {} });
    expect(() => readDesign(dir)).toThrow(/does not match its folder/);
  });

  it("accepts the engine's full site.json and ignores the fields it does not use", () => {
    const full = { ...site, companyId: null, status: "draft", modules: {}, pages: ["home"] };
    const dir = scratchSite("demo-site", full, { home: {} });
    expect(readDesign(dir).site).toEqual({
      schemaVersion: 1,
      slug: "demo-site",
      profile: site.profile,
      locales: site.locales,
      pages: ["home"],
    });
  });

  it("refuses page ids that could escape the pages folder", () => {
    const dir = scratchSite("demo-site", { ...site, pages: ["../site"] }, {});
    expect(() => readDesign(dir)).toThrow();
  });

  it("refuses a page file whose id differs from site.json", () => {
    const real = readDesign(SITE_DIR);
    const home = { ...(real.pages[0] as object), id: "landing" };
    const dir = scratchSite("p0-05-test", { ...real.site }, { home });
    expect(() => buildSnapshot(readDesign(dir), catalog())).toThrow(/has id "landing"/);
  });
});
