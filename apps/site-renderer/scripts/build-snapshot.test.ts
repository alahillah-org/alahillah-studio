import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serializeSnapshot } from "@alahillah/engine";
import { describe, expect, it } from "vitest";
import { FIXTURE_CATALOG, FIXTURE_SITE, FIXTURE_SNAPSHOT } from "../test/fixture.ts";
import { parseCatalogFile, snapshotFromFiles, type CatalogFile } from "./build-snapshot.ts";

const catalog = (): CatalogFile =>
  parseCatalogFile(JSON.parse(readFileSync(FIXTURE_CATALOG, "utf8")));

/** A copy of the fixture design in a scratch folder named `folder`, after `edit`. */
function scratchSite(folder: string, edit: (dir: string) => void = () => {}): string {
  const dir = join(mkdtempSync(join(tmpdir(), "renderer-design-")), folder);
  cpSync(FIXTURE_SITE, dir, { recursive: true });
  edit(dir);
  return dir;
}

function editJson(file: string, edit: (json: Record<string, unknown>) => void) {
  const json = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  edit(json);
  writeFileSync(file, JSON.stringify(json));
}

describe("snapshotFromFiles", () => {
  it("freezes the fixture design and catalog into the committed sample snapshot, byte for byte", () => {
    const fresh = serializeSnapshot(snapshotFromFiles(FIXTURE_SITE, catalog(), "fixture"));
    // If this fails after a deliberate change: `pnpm --filter @alahillah/site-renderer snapshot:sample`.
    expect(fresh).toBe(readFileSync(FIXTURE_SNAPSHOT, "utf8"));
  });

  it("lists services per locale in sort order, leaving out a service without a name there", () => {
    const { en, ar } = snapshotFromFiles(FIXTURE_SITE, catalog(), "x").locales;
    expect(en?.catalog.services.map((s) => s.name)).toEqual([
      "Deep cleaning",
      "Sofa and carpet cleaning",
      "Office cleaning",
      "Window cleaning",
      "Pest control",
    ]);
    // "Pest control" has no Arabic name: hidden on Arabic pages, never shown in English.
    expect(ar?.catalog.services.map((s) => s.name)).toEqual([
      "تنظيف عميق",
      "تنظيف الكنب والسجاد",
      "تنظيف المكاتب",
      "تنظيف النوافذ",
    ]);
  });

  it("hides a service's price or photo only in the locale that lacks its text", () => {
    const { en, ar } = snapshotFromFiles(FIXTURE_SITE, catalog(), "x").locales;
    // "On request" has no Arabic text: the Arabic office cleaning service shows no price.
    expect(en?.catalog.services[2]?.priceLabel).toBe("On request");
    expect(ar?.catalog.services[2]?.name).toBe("تنظيف المكاتب");
    expect(ar?.catalog.services[2]).not.toHaveProperty("priceLabel");
    // The sofa photo's alt text is English only: the Arabic page shows the service without it.
    expect(en?.catalog.services[1]?.photo?.photoId).toBe("9c4d5e6f-7081-4c92-9dae-2f3a4b5c6d7e");
    expect(ar?.catalog.services[1]).not.toHaveProperty("photo");
  });

  it("refuses a catalog for another site", () => {
    expect(() =>
      snapshotFromFiles(FIXTURE_SITE, { ...catalog(), slug: "other-site" }, "x"),
    ).toThrow(/catalog is for "other-site"/);
  });

  it("refuses a design whose folder and slug differ (the loader's own checks)", () => {
    expect(() => snapshotFromFiles(scratchSite("another-folder"), catalog(), "x")).toThrow(
      /must match its folder/,
    );
  });

  it("checks section props against the real section registry", () => {
    const dir = scratchSite("sample-site", (site) =>
      editJson(join(site, "pages", "home.json"), (page) => {
        const content = (page["puck"] as { content: { props: Record<string, unknown> }[] }).content;
        const hero = content[1];
        if (hero) hero.props["variant"] = "spinning";
      }),
    );
    expect(() => snapshotFromFiles(dir, catalog(), "x")).toThrow(/home-hero/);
  });

  it("refuses page ids that could escape the pages folder", () => {
    const dir = scratchSite("sample-site", (site) =>
      editJson(join(site, "site.json"), (json) => {
        json["pages"] = ["../site"];
      }),
    );
    expect(() => snapshotFromFiles(dir, catalog(), "x")).toThrow();
  });
});

describe("parseCatalogFile", () => {
  it("ignores fields added by newer tooling (the live commit may be months older)", () => {
    const parsed = parseCatalogFile({ ...catalog(), siteId: "x", products: [], futureField: 1 });
    expect(parsed).toEqual(catalog());
  });

  it("accepts the P0-05 shape: id, name and sort only", () => {
    const parsed = parseCatalogFile({
      catalogFormat: 1,
      slug: "sample-site",
      services: [{ id: "22222222-2222-4222-8222-222222222222", name: { en: "Trim" }, sort: 1 }],
    });
    const snapshot = snapshotFromFiles(FIXTURE_SITE, parsed, "x");
    expect(snapshot.locales.en?.catalog.services).toEqual([
      {
        id: "22222222-2222-4222-8222-222222222222",
        slug: "22222222-2222-4222-8222-222222222222",
        name: "Trim",
        category: null,
        featured: false,
        sort: 1,
      },
    ]);
  });

  it("refuses another catalog format", () => {
    expect(() => parseCatalogFile({ ...catalog(), catalogFormat: 2 })).toThrow();
  });
});
