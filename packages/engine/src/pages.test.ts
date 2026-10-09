import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadSite } from "./loader.ts";
import {
  addPage,
  deletePage,
  movePage,
  renamePage,
  setPageSeo,
  setPageSlug,
  type PageResult,
  type SiteDesign,
} from "./pages.ts";
import { createSectionRegistry } from "./upgrades.ts";

const sectionRegistry = createSectionRegistry([], { allowUnknown: true });
const loaded = loadSite(join(import.meta.dirname, "..", "fixtures", "sites", "valid-site"), {
  sectionRegistry,
});
const design: SiteDesign = { site: loaded.site, pages: loaded.pages };

function designOf(result: PageResult): SiteDesign {
  if (!result.ok) throw new Error(`refused: ${result.problem}`);
  return result.design;
}
const page = (d: SiteDesign, id: string) => d.pages.find((p) => p.id === id);

describe("page management (P1-09 Pages panel)", () => {
  it("adds a page after another, with an English slug and the given sections", () => {
    const next = designOf(
      addPage(design, {
        id: "contact",
        nav: { en: "Contact", ar: "اتصل بنا" },
        content: [],
        afterId: "home",
      }),
    );
    expect(next.site.pages).toEqual(["home", "contact", "about", "offers"]);
    expect(page(next, "contact")).toMatchObject({ slug: { en: "contact" }, seo: {} });
    expect(design.site.pages).toEqual(["home", "about", "offers"]); // input untouched
  });

  it("refuses invalid or taken page ids and a page without a name", () => {
    const add = (id: string, nav = { en: "X" }) => addPage(design, { id, nav, content: [] });
    expect(add("About Us")).toEqual({ ok: false, problem: "invalid-id" });
    expect(add("about")).toEqual({ ok: false, problem: "duplicate-id" });
    expect(add("new", { en: " " })).toEqual({ ok: false, problem: "nav-required" });
  });

  it("renames and reorders pages; the ends stay put", () => {
    const renamed = designOf(renamePage(design, "about", { en: "Our story", ar: "قصتنا" }));
    expect(page(renamed, "about")?.nav).toEqual({ en: "Our story", ar: "قصتنا" });
    expect(designOf(movePage(design, "offers", -1)).site.pages).toEqual([
      "home",
      "offers",
      "about",
    ]);
    expect(designOf(movePage(design, "home", -1)).site.pages).toEqual(design.site.pages);
  });

  it("deletes a page but never the home page", () => {
    const next = designOf(deletePage(design, "offers"));
    expect(next.site.pages).toEqual(["home", "about"]);
    expect(page(next, "offers")).toBeUndefined();
    expect(deletePage(design, "home")).toEqual({ ok: false, problem: "home-page" });
    expect(deletePage(design, "nope")).toEqual({ ok: false, problem: "unknown-page" });
  });

  it("sets slugs per language: valid, unique in that language, Arabic allowed", () => {
    const arabic = designOf(setPageSlug(design, "offers", "ar", "عروض"));
    expect(page(arabic, "offers")?.slug).toEqual({ en: "offers", ar: "عروض" });
    expect(setPageSlug(design, "offers", "ar", "من-نحن")).toEqual({
      ok: false,
      problem: "duplicate-slug",
    });
    expect(setPageSlug(design, "offers", "en", "Offers!")).toEqual({
      ok: false,
      problem: "invalid-slug",
    });
    // The same slug in the other language is fine.
    expect(setPageSlug(design, "offers", "ar", "offers").ok).toBe(true);
    const removed = designOf(setPageSlug(design, "about", "ar", undefined));
    expect(page(removed, "about")?.slug).toEqual({ en: "about" });
  });

  it("sets SEO per language within the schema's limits", () => {
    const next = designOf(
      setPageSeo(design, "offers", "ar", { title: "عروض", description: "أفضل العروض" }),
    );
    expect(page(next, "offers")?.seo["ar"]).toEqual({ title: "عروض", description: "أفضل العروض" });
    expect(setPageSeo(design, "offers", "en", { title: " ", description: "" })).toEqual({
      ok: false,
      problem: "seo-title-required",
    });
    expect(setPageSeo(design, "offers", "en", { title: "x".repeat(201), description: "" })).toEqual(
      { ok: false, problem: "seo-too-long" },
    );
  });
});
