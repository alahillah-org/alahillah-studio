import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as prettier from "prettier";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { DesignError, loadSite } from "./loader.ts";
import { createSectionRegistry } from "./upgrades.ts";
import { writeSite } from "./writer.ts";

const sectionRegistry = createSectionRegistry([], { allowUnknown: true });
const loaded = loadSite(join(import.meta.dirname, "..", "fixtures", "sites", "valid-site"), {
  sectionRegistry,
});
const doc = { site: loaded.site, pages: loaded.pages };
const scratch = (name = "valid-site") => join(mkdtempSync(join(tmpdir(), "engine-writer-")), name);

describe("writeSite", () => {
  it("writes site.json and one file per page, Prettier-clean, with keys in sorted order", async () => {
    const dir = scratch();
    const result = await writeSite(dir, doc, { sectionRegistry });
    expect(result).toEqual({
      // site.json last: an interrupted save never lists a page that was not written.
      written: ["pages/home.json", "pages/about.json", "pages/offers.json", "site.json"],
      orphans: [],
    });
    const site = readFileSync(join(dir, "site.json"), "utf8");
    expect(await prettier.check(site, { filepath: join(dir, "site.json") })).toBe(true);
    expect(Object.keys(JSON.parse(site) as object)).toEqual([...Object.keys(doc.site)].sort());
    // What was written loads back to the same documents.
    expect(loadSite(dir, { sectionRegistry })).toEqual({ ...doc, upgrades: [] });
  });

  it("writes the same bytes whatever the key order, and leaves unchanged files alone", async () => {
    const dir = scratch();
    await writeSite(dir, doc, { sectionRegistry });
    const before = readFileSync(join(dir, "pages", "home.json"), "utf8");
    const reversed = JSON.parse(JSON.stringify(doc.site), (_key, value: unknown) =>
      typeof value === "object" && value !== null && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).reverse())
        : value,
    ) as typeof doc.site;
    expect(await writeSite(dir, { ...doc, site: reversed }, { sectionRegistry })).toEqual({
      written: [],
      orphans: [],
    });
    expect(readFileSync(join(dir, "pages", "home.json"), "utf8")).toBe(before);
  });

  it("validates before writing anything", async () => {
    const dir = scratch();
    const broken = { ...doc, site: { ...doc.site, companyId: null } }; // a live site needs one
    await expect(writeSite(dir, broken, { sectionRegistry })).rejects.toThrow(DesignError);
    expect(existsSync(dir)).toBe(false);

    const missingPage = { ...doc, pages: doc.pages.slice(1) };
    await expect(writeSite(dir, missingPage, { sectionRegistry })).rejects.toThrow(
      /site\.json: pages: "home" has no page/,
    );
    await expect(writeSite(scratch("elsewhere"), doc, { sectionRegistry })).rejects.toThrow(
      /must match its folder/,
    );
  });

  it("refuses what the loader would refuse: duplicate slugs and section props", async () => {
    const dir = scratch();
    const pages = doc.pages.map((page) =>
      page.id === "offers" ? { ...page, slug: { en: "about" } } : page,
    );
    await expect(writeSite(dir, { ...doc, pages }, { sectionRegistry })).rejects.toThrow(
      'pages/offers.json: slug.en: "about" is also used by about',
    );
    const strictHero = createSectionRegistry(
      [{ type: "Hero", version: 1, schema: z.looseObject({ subtitle: z.string() }) }],
      { allowUnknown: true },
    );
    await expect(writeSite(dir, doc, { sectionRegistry: strictHero })).rejects.toThrow(
      "pages/home.json: section home-hero (Hero): subtitle:",
    );
    expect(existsSync(dir)).toBe(false);
  });

  it("writes site.json only for settings, leaving the stored pages untouched (rule 2)", async () => {
    const dir = scratch();
    await writeSite(dir, doc, { sectionRegistry });
    writeFileSync(
      join(dir, "pages", "home.json"),
      readFileSync(join(dir, "pages", "home.json"), "utf8") + "\n",
    );
    const before = readFileSync(join(dir, "pages", "home.json"), "utf8");
    const site = { ...doc.site, theme: { ...doc.site.theme, preset: "forest" as const } };
    const result = await writeSite(dir, { ...doc, site }, { sectionRegistry, siteJsonOnly: true });
    expect(result).toEqual({ written: ["site.json"], orphans: [] });
    expect(readFileSync(join(dir, "pages", "home.json"), "utf8")).toBe(before);
  });

  it("writes only the pages the editor saved, leaving the others untouched (rule 2)", async () => {
    const dir = scratch();
    await writeSite(dir, doc, { sectionRegistry });
    const aboutPath = join(dir, "pages", "about.json");
    writeFileSync(aboutPath, readFileSync(aboutPath, "utf8") + "\n");
    const before = readFileSync(aboutPath, "utf8");
    const pages = doc.pages.map((page) =>
      page.id === "home" ? { ...page, nav: { en: "Start", ar: "البداية" } } : page,
    );
    const result = await writeSite(
      dir,
      { ...doc, pages },
      { sectionRegistry, onlyPages: ["home"] },
    );
    expect(result).toEqual({ written: ["pages/home.json"], orphans: [] });
    expect(readFileSync(aboutPath, "utf8")).toBe(before);
    expect(readFileSync(join(dir, "pages", "home.json"), "utf8")).toContain("البداية");
  });

  it("can leave site.json alone when only page content changed", async () => {
    const dir = scratch();
    await writeSite(dir, doc, { sectionRegistry });
    const sitePath = join(dir, "site.json");
    writeFileSync(sitePath, readFileSync(sitePath, "utf8") + "\n");
    const before = readFileSync(sitePath, "utf8");
    const pages = doc.pages.map((page) =>
      page.id === "home" ? { ...page, nav: { en: "Start", ar: "البداية" } } : page,
    );
    const result = await writeSite(
      dir,
      { ...doc, pages },
      { sectionRegistry, onlyPages: ["home"], writeSiteJson: false },
    );
    expect(result.written).toEqual(["pages/home.json"]);
    expect(readFileSync(sitePath, "utf8")).toBe(before);
  });

  it("deletes a removed page's file only after site.json stops listing it", async () => {
    const dir = scratch();
    await writeSite(dir, doc, { sectionRegistry });
    const site = { ...doc.site, pages: doc.site.pages.filter((id) => id !== "offers") };
    const pages = doc.pages.filter((page) => page.id !== "offers");
    const result = await writeSite(
      dir,
      { site, pages },
      { sectionRegistry, onlyPages: [], removePages: ["offers"] },
    );
    expect(result).toEqual({ written: ["site.json", "pages/offers.json"], orphans: [] });
    expect(existsSync(join(dir, "pages", "offers.json"))).toBe(false);
  });

  it("refuses page ids that are not slugs, so no file outside pages/ is touched", async () => {
    const dir = scratch();
    await writeSite(dir, doc, { sectionRegistry });
    writeFileSync(join(dir, "victim.json"), "{}\n");
    await expect(
      writeSite(dir, doc, { sectionRegistry, removePages: ["../victim"] }),
    ).rejects.toThrow(DesignError);
    await expect(
      writeSite(dir, doc, { sectionRegistry, onlyPages: ["../victim"] }),
    ).rejects.toThrow(DesignError);
    expect(existsSync(join(dir, "victim.json"))).toBe(true);
  });

  it("refuses to remove a page site.json still lists, or to save an unlisted one", async () => {
    const dir = scratch();
    await writeSite(dir, doc, { sectionRegistry });
    await expect(writeSite(dir, doc, { sectionRegistry, removePages: ["home"] })).rejects.toThrow(
      DesignError,
    );
    await expect(writeSite(dir, doc, { sectionRegistry, onlyPages: ["nope"] })).rejects.toThrow(
      DesignError,
    );
    expect(existsSync(join(dir, "pages", "home.json"))).toBe(true);
  });

  it("reports page files that site.json no longer lists, without deleting them", async () => {
    const dir = scratch();
    await writeSite(dir, doc, { sectionRegistry });
    writeFileSync(join(dir, "pages", "old.json"), "{}\n");
    const result = await writeSite(dir, doc, { sectionRegistry });
    expect(result.orphans).toEqual(["pages/old.json"]);
    expect(existsSync(join(dir, "pages", "old.json"))).toBe(true);
  });

  it("leaves no temporary files behind", async () => {
    const dir = scratch();
    await writeSite(dir, doc, { sectionRegistry });
    expect(readdirSync(dir).sort()).toEqual(["pages", "site.json"]);
    expect(readdirSync(join(dir, "pages")).sort()).toEqual([
      "about.json",
      "home.json",
      "offers.json",
    ]);
  });
});
