import { createSectionRegistry, loadSite } from "@alahillah/engine/node";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { lineDiff } from "./diff.ts";
import { canSaveAsTemplate, prepareTemplate } from "./save-template.ts";

const registry = createSectionRegistry([], { allowUnknown: true });
const site = loadSite(
  path.join(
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
  ),
  { sectionRegistry: registry },
);

describe("lineDiff", () => {
  it("marks kept, removed and added lines", () => {
    expect(lineDiff("a\nb\nc", "a\nc\nd")).toEqual([
      { kind: "same", text: "a" },
      { kind: "removed", text: "b" },
      { kind: "same", text: "c" },
      { kind: "added", text: "d" },
    ]);
    expect(lineDiff("", "x")).toEqual([{ kind: "added", text: "x" }]);
  });
});

describe("prepareTemplate", () => {
  const input = {
    template: "tailoring",
    category: "tailoring",
    title: { en: "Tailoring", ar: "الخياطة" },
    description: { en: "For tailors", ar: "للخياطين" },
  };
  const catalog = [
    {
      name: { en: "Suit", ar: "بدلة" },
      categoryName: null,
      priceLabel: { en: "AED 900", ar: "900 د.إ" },
      featured: true,
      sort: 1,
    },
  ];

  it("previews every file, showing the customer details removed (acceptance criterion 3)", () => {
    const prepared = prepareTemplate(site, catalog, input, registry);
    expect(prepared.files.map((file) => file.file)).toEqual([
      "site.json",
      "catalog-seed.json",
      "pages/home.json",
      "pages/about.json",
      "pages/offers.json",
    ]);
    const siteDiff = prepared.files[0]?.diff ?? [];
    const removed = siteDiff
      .filter((line) => line.kind === "removed")
      .map((line) => line.text)
      .join("\n");
    const added = siteDiff
      .filter((line) => line.kind === "added")
      .map((line) => line.text)
      .join("\n");
    expect(removed).toContain("companyId");
    expect(removed).toContain("sidr.example.ae");
    expect(added).not.toMatch(/companyId|sidr\.example\.ae|\+971/);
    // The price text itself: a bare /900/ also matched the random section ids now and then.
    expect(JSON.stringify(prepared.doc)).not.toMatch(/AED 900|900 د\.إ/);
  });

  it("finds customer details left in the page text and catalog (acceptance criterion 3)", () => {
    const pages = site.pages.map((page) =>
      page.id === "about"
        ? {
            ...page,
            puck: {
              ...page.puck,
              content: [
                ...page.puck.content,
                {
                  type: "TextBlock",
                  props: {
                    id: "contact-note",
                    _v: 1,
                    heading: { en: "Call Sidr Tailoring", ar: "اتصل بنا" },
                    body: {
                      en: "Write to hello@sidr.example or call ٠٥٠ ١٢٣ ٤٥٦٧.",
                      ar: "اتصل على +971 50 123 4567",
                    },
                  },
                },
              ],
            },
          }
        : page,
    );
    const prepared = prepareTemplate({ site: site.site, pages }, catalog, input, registry);
    const found = (findings: { file: string; path: string; found: string }[]) =>
      findings.map((f) => [f.file, f.path, f.found]);
    // The fixture's home page SEO title is the business name: found too.
    const seo = [
      ["pages/home.json", "seo.ar.title", "خياطة السدر"],
      ["pages/home.json", "seo.en.title", "Sidr Tailoring"],
    ];
    expect(found(prepared.findings)).toEqual([
      ...seo,
      ["pages/about.json", "puck.content.3.props.body.ar", "+971 50 123 4567"],
      ["pages/about.json", "puck.content.3.props.body.en", "hello@sidr.example"],
      ["pages/about.json", "puck.content.3.props.heading.en", "Sidr Tailoring"],
    ]);
    expect(found(prepareTemplate(site, catalog, input, registry).findings)).toEqual(seo);
  });

  it("matches names as whole words, and finds the company's own number in any spacing", () => {
    const spa = {
      ...site.site,
      profile: {
        ...site.site.profile,
        name: { en: "Spa", ar: "سبا" },
        whatsapp: "+971 50 123 4567",
      },
    };
    const page = (text: string) => ({
      ...site.pages[0]!,
      seo: {},
      puck: {
        root: {},
        content: [{ type: "TextBlock", props: { id: "t", _v: 1, body: { en: text } } }],
      },
    });
    const scan = (text: string) =>
      prepareTemplate({ site: spa, pages: [page(text)] }, [], input, registry).findings.map(
        (f) => f.found,
      );
    expect(scan("A spacious, calm room.")).toEqual([]);
    expect(scan("Welcome to Spa!")).toEqual(["Spa"]);
    expect(scan("Call 050.123.4567")).toEqual(["050.123.4567"]);
    // A spacing the generic pattern misses: still the company's own number.
    expect(scan("WhatsApp 50 / 123 / 4567")).toEqual(["501234567"]);
  });

  it("is allowed only for a site with a published production release", () => {
    expect(canSaveAsTemplate({ mode: "production", live_release_id: "r1" })).toBe(true);
    expect(canSaveAsTemplate({ mode: "demo", live_release_id: "r1" })).toBe(false);
    expect(canSaveAsTemplate({ mode: "production", live_release_id: null })).toBe(false);
    expect(canSaveAsTemplate(null)).toBe(false);
  });
});
