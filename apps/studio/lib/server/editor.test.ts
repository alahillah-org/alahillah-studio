import { createSectionRegistry } from "@alahillah/engine/node";
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { designHash, EditorError, loadDesign, saveDesign } from "./editor";

const registry = createSectionRegistry([], { allowUnknown: true });
const FIXTURE = path.join(
  import.meta.dirname,
  "..",
  "..",
  "..",
  "..",
  "packages",
  "engine",
  "fixtures",
  "sites",
  "valid-site",
);

function scratch() {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), "studio-editor-")), "valid-site");
  cpSync(FIXTURE, dir, { recursive: true });
  return dir;
}

describe("saveDesign (P1-09 Save)", () => {
  it("writes only the changed page and leaves the others byte for byte", async () => {
    const dir = scratch();
    const about = readFileSync(path.join(dir, "pages", "about.json"), "utf8");
    const { site, pages, baseHash } = loadDesign(dir, registry);
    const home = pages.find((page) => page.id === "home");
    if (!home) throw new Error("fixture");
    const result = await saveDesign(
      dir,
      {
        baseHash,
        pageIds: site.pages,
        changed: [{ ...home, nav: { en: "Start", ar: "البداية" } }],
      },
      registry,
    );
    expect(result.written).toEqual(["pages/home.json"]);
    expect(readFileSync(path.join(dir, "pages", "about.json"), "utf8")).toBe(about);
    expect(readFileSync(path.join(dir, "pages", "home.json"), "utf8")).toContain("البداية");
    expect(result.baseHash).toBe(designHash(dir));
  });

  it("adds, reorders and deletes pages through the page list", async () => {
    const dir = scratch();
    const { pages, baseHash } = loadDesign(dir, registry);
    const offers = pages.find((page) => page.id === "offers");
    if (!offers) throw new Error("fixture");
    const contact = { ...offers, id: "contact", slug: { en: "contact" }, nav: { en: "Contact" } };
    const result = await saveDesign(
      dir,
      { baseHash, pageIds: ["home", "contact", "about"], changed: [contact] },
      registry,
    );
    expect(result.written.sort()).toEqual(["pages/contact.json", "pages/offers.json", "site.json"]);
    expect(existsSync(path.join(dir, "pages", "offers.json"))).toBe(false);
    expect(loadDesign(dir, registry).site.pages).toEqual(["home", "contact", "about"]);
  });

  it("refuses to overwrite files that changed on disk since the editor loaded them", async () => {
    const dir = scratch();
    const { site, pages, baseHash } = loadDesign(dir, registry);
    writeFileSync(
      path.join(dir, "pages", "about.json"),
      readFileSync(path.join(dir, "pages", "about.json"), "utf8") + "\n",
    );
    await expect(
      saveDesign(dir, { baseHash, pageIds: site.pages, changed: pages.slice(0, 1) }, registry),
    ).rejects.toThrow(EditorError);
  });
});

describe("saveDesign refuses hostile input and touches nothing (security review P1-09)", () => {
  it.each([
    ["a page id with a path", (pages: string[]) => ({ pageIds: [...pages, "../x"] })],
    ["a page listed twice", (pages: string[]) => ({ pageIds: [...pages, pages[0] ?? ""] })],
  ])("%s", async (_name, make) => {
    const dir = scratch();
    const before = designHash(dir);
    const { site, baseHash } = loadDesign(dir, registry);
    await expect(
      saveDesign(dir, { baseHash, changed: [], ...make(site.pages) }, registry),
    ).rejects.toThrow();
    expect(designHash(dir)).toBe(before);
  });

  it("a changed page whose id is a path", async () => {
    const dir = scratch();
    const before = designHash(dir);
    const { site, pages, baseHash } = loadDesign(dir, registry);
    const evil = { ...(pages[0] as (typeof pages)[number]), id: "../evil" };
    await expect(
      saveDesign(dir, { baseHash, pageIds: site.pages, changed: [evil] }, registry),
    ).rejects.toThrow();
    expect(designHash(dir)).toBe(before);
  });
});
