import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  alternateHref,
  findPage,
  localizeSections,
  pageHref,
  publishedLocales,
  publishedPages,
} from "./site";
import { parseSnapshot, type Snapshot } from "./snapshot-schema";

const fixture: unknown = JSON.parse(
  readFileSync(new URL("../fixtures/sample-snapshot.json", import.meta.url), "utf8"),
);

function sample(): Snapshot {
  return parseSnapshot(structuredClone(fixture));
}

function page(snapshot: Snapshot, id: string) {
  const found = snapshot.pages.find((p) => p.id === id);
  if (!found) throw new Error(`fixture has no page ${id}`);
  return found;
}

describe("published locales and pages", () => {
  it("publishes both pages in English and Arabic for the sample", () => {
    const snapshot = sample();
    expect(publishedLocales(snapshot)).toEqual(["en", "ar"]);
    for (const locale of ["en", "ar"] as const) {
      expect(publishedPages(snapshot, locale).map((p) => p.path)).toEqual([[], ["about"]]);
    }
  });

  it("does not publish Arabic until it is reviewed", () => {
    const snapshot = sample();
    snapshot.site.locales.ar.reviewed = false;
    expect(publishedLocales(snapshot)).toEqual(["en"]);
    expect(publishedPages(snapshot, "ar")).toEqual([]);
  });

  it("does not publish a draft locale", () => {
    const snapshot = sample();
    snapshot.site.locales.en.status = "draft";
    expect(publishedLocales(snapshot)).toEqual(["ar"]);
  });

  it("does not publish a locale without the site name in that language", () => {
    const snapshot = sample();
    snapshot.site.profile.name.ar = "  ";
    expect(publishedLocales(snapshot)).toEqual(["en"]);
  });

  it("hides a page whose Arabic SEO text is missing, without falling back to English", () => {
    const snapshot = sample();
    delete page(snapshot, "about").seo.ar;
    expect(publishedPages(snapshot, "ar").map((p) => p.page.id)).toEqual(["home"]);
    expect(findPage(snapshot, "ar", ["about"])).toBeNull();
    expect(findPage(snapshot, "en", ["about"])?.title).toBe("About Bright Clean");
  });

  it("drops a locale whose home page is hidden (an export cannot have an empty locale)", () => {
    const snapshot = sample();
    page(snapshot, "home").nav.ar = "";
    expect(publishedLocales(snapshot)).toEqual(["en"]);
  });
});

describe("localizeSections", () => {
  it("returns the Arabic text of every section", () => {
    const sections = localizeSections(page(sample(), "home"), "ar");
    expect(sections.map((s) => s.type)).toEqual(["Hero", "TextBlock", "ImageText"]);
    expect(sections[0]).toMatchObject({ title: "مساحات نظيفة تمامًا في كل مرة" });
    expect(sections[1]).toMatchObject({ body: [expect.any(String), expect.any(String)] });
  });

  it("hides a section whose Arabic text is missing", () => {
    const snapshot = sample();
    const home = page(snapshot, "home");
    const textBlock = home.puck.content[1];
    if (textBlock?.type !== "TextBlock") throw new Error("fixture changed");
    delete textBlock.props.body.ar;
    expect(localizeSections(home, "ar").map((s) => s.id)).toEqual(["home-hero", "home-team"]);
    expect(localizeSections(home, "en").map((s) => s.id)).toHaveLength(3);
  });

  it("hides an image without alt text in that language", () => {
    const snapshot = sample();
    const home = page(snapshot, "home");
    const hero = home.puck.content[0];
    if (hero?.type !== "Hero" || !hero.props.image) throw new Error("fixture changed");
    delete hero.props.image.alt.ar;
    expect(localizeSections(home, "ar")[0]).toMatchObject({ type: "Hero", image: null });
  });
});

describe("links", () => {
  it("builds trailing-slash paths that match the exported files", () => {
    expect(pageHref("en", [])).toBe("/en/");
    expect(pageHref("ar", ["about"])).toBe("/ar/about/");
  });

  it("switches language to the same page, or to the home page when it is hidden", () => {
    const snapshot = sample();
    expect(alternateHref(snapshot, page(snapshot, "about"), "ar")).toBe("/ar/about/");
    delete page(snapshot, "about").seo.ar;
    expect(alternateHref(snapshot, page(snapshot, "about"), "ar")).toBe("/ar/");
    expect(alternateHref(snapshot, null, "ar")).toBe("/ar/");
  });

  it("offers no switch to an unpublished locale", () => {
    const snapshot = sample();
    snapshot.site.locales.ar.reviewed = false;
    expect(alternateHref(snapshot, page(snapshot, "home"), "ar")).toBeNull();
  });
});
