import type { PageFile, SiteFile } from "@alahillah/engine";
import { SECTIONS } from "@alahillah/sections";
import { describe, expect, it } from "vitest";
import { merge, project, type ComponentData, type PageData } from "../bilingual";
import { FIXTURE_SECTIONS } from "../../test/fixtures/sections";
import { editorSchema, pageData, withPageData } from "./schema";
import { catalogServices, siteInfo } from "./site-context";
import { findComponent, replaceComponent, upgradedComponent } from "./upgrade";

const schema = editorSchema(SECTIONS);
const noSlots = () => [] as const;

/** Every section with its default props, as a new page would store it. */
const allSections: PageData = {
  root: {},
  content: SECTIONS.map((section, index) => ({
    type: section.type,
    props: { ...structuredClone(section.defaultProps), id: `s${index}` },
  })),
};

describe("editor schema (ADR-0010 condition 2: derived from the Puck fields)", () => {
  it("round-trips every section's default props in both languages", () => {
    for (const locale of ["en", "ar"] as const) {
      const projected = project(allSections, locale, schema);
      expect(merge(allSections, projected, locale, schema, () => "x")).toEqual(allSections);
    }
  });

  it("projects every translated default prop to plain text, never { en, ar }", () => {
    const projected = project(allSections, "ar", schema);
    const stillBilingual = JSON.stringify(projected).match(/"en":/g) ?? [];
    expect(stillBilingual).toEqual([]);
  });

  it("converts a stored page to the projection's document and back", () => {
    const page: PageFile = {
      id: "home",
      slug: { en: "" },
      nav: { en: "Home" },
      seo: {},
      puck: { root: {}, content: allSections.content as PageFile["puck"]["content"] },
    };
    expect(withPageData(page, pageData(page))).toEqual(page);
  });
});

describe("Upgrade section (acceptance criterion 5)", () => {
  const [v1, v2] = FIXTURE_SECTIONS;
  const note = (id: string): ComponentData => ({
    type: "FixtureNote",
    props: { id, _v: 1, title: { en: id, ar: `ع ${id}` } },
  });
  const doc: PageData = { root: {}, content: [note("a"), note("b")] };

  it("replaces only the targeted instance, keeping its id and both languages", () => {
    const target = findComponent(doc.content, "b", noSlots);
    expect(target).not.toBeNull();
    const next = target && upgradedComponent(target, v1, v2);
    expect(next).toEqual({
      type: "FixtureNoteV2",
      props: { id: "b", _v: 1, title: { en: "b", ar: "ع b" } },
    });
    const upgraded = next && replaceComponent(doc, "b", next, noSlots);
    expect(upgraded?.content).toEqual([note("a"), next]);
    expect(doc.content).toEqual([note("a"), note("b")]); // input untouched
  });

  it("finds and replaces instances inside slots", () => {
    const slots = (type: string) => (type === "Columns" ? ["left"] : []);
    const nested: PageData = {
      root: {},
      content: [{ type: "Columns", props: { id: "c", left: [note("x")] } }],
    };
    const found = findComponent(nested.content, "x", slots);
    const next = found && upgradedComponent(found, v1, v2);
    expect(next && replaceComponent(nested, "x", next, slots).content[0]?.props["left"]).toEqual([
      next,
    ]);
  });

  it("refuses a section that is not superseded, or the wrong replacement", () => {
    expect(upgradedComponent(note("a"), v2, v1)).toBeNull();
    expect(upgradedComponent(note("a"), v1, v1)).toBeNull();
  });
});

describe("canvas context", () => {
  const site = {
    profile: {
      name: { en: "Bright", ar: "برايت" },
      phone: "+971 4 123 4567",
      hours: [],
      location: {},
      social: {},
    },
    pages: ["home", "about", "offers"],
  } as unknown as SiteFile;
  const page = (id: string, slug: PageFile["slug"], nav: PageFile["nav"]): PageFile => ({
    id,
    slug,
    nav,
    seo: {},
    puck: { root: {}, content: [] },
  });
  const pages = [
    page("home", { en: "", ar: "" }, { en: "Home", ar: "الرئيسية" }),
    page("about", { en: "about", ar: "من-نحن" }, { en: "About", ar: "من نحن" }),
    page("offers", { en: "offers" }, { en: "Offers" }),
  ];

  it("builds the menu in the edited language; pages missing there are left out", () => {
    const info = siteInfo(site, pages, "ar", "about");
    expect(info.name).toBe("برايت");
    expect(info.nav).toEqual([
      { label: "الرئيسية", href: "/ar/", current: false },
      { label: "من نحن", href: "/ar/من-نحن/", current: true },
    ]);
    expect(info.pageHrefs).toEqual({ home: "/ar/", about: "/ar/من-نحن/" });
  });

  it("shows visible services named in that language, never the other language", () => {
    const row = {
      id: "1",
      name: { en: "Sofas", ar: "كنب" },
      short_desc: { en: "Deep clean" },
      price_label: null,
      category_id: "c1",
      featured: true,
      visible: true,
      photo_id: "p1",
    };
    const rows = [
      row,
      { ...row, id: "2", name: { en: "Carpets" } },
      { ...row, id: "3", visible: false },
    ];
    expect(catalogServices(rows, "ar", () => ({ ar: "كنبة" }))).toEqual([
      {
        id: "1",
        name: "كنب",
        category: "c1",
        featured: true,
        photo: { photoId: "p1", alt: "كنبة" },
      },
    ]);
  });
});
