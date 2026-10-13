import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadSite } from "./loader.ts";
import type { CatalogInput, SiteFile } from "./schemas.ts";
import {
  buildSnapshot,
  localizeSection,
  checkLocalizedText,
  publishedLocales,
  resolveLocalized,
  serializeSnapshot,
  SnapshotError,
  type BuildSnapshotInput,
} from "./snapshot.ts";
import { createSectionRegistry } from "./upgrades.ts";

const sectionRegistry = createSectionRegistry([], { allowUnknown: true });
const loaded = loadSite(join(import.meta.dirname, "..", "fixtures", "sites", "valid-site"), {
  sectionRegistry,
});

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const catalog: CatalogInput = {
  services: [
    {
      id: id(3),
      name: { en: "Alterations", ar: "تعديلات" },
      category: null,
      featured: true,
      sort: 2,
    },
    {
      id: id(1),
      name: { en: "Two-piece suit", ar: "بدلة قطعتين" },
      category: "suits",
      featured: true,
      sort: 1,
    },
    { id: id(2), name: { en: "Waistcoat" }, category: "suits", featured: false, sort: 1 },
    {
      id: id(4),
      name: { en: "Tuxedo", ar: "بدلة سهرة" },
      category: "suits",
      featured: false,
      sort: 1,
    },
  ],
};

function input(overrides: Partial<BuildSnapshotInput> = {}): BuildSnapshotInput {
  return {
    site: loaded.site,
    pages: loaded.pages,
    catalog,
    engineVersion: "fd7e95b",
    sectionRegistry,
    ...overrides,
  };
}

function withLocales(locales: SiteFile["locales"]): SiteFile {
  return { ...loaded.site, locales };
}

/** The same data with every object's keys in reverse order. */
function reverseKeys<T>(value: T): T {
  if (Array.isArray(value)) return value.map(reverseKeys) as T;
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .reverse()
      .map(([key, child]) => [key, reverseKeys(child)]),
  ) as T;
}

describe("buildSnapshot", () => {
  it("is deterministic: shuffled key order and input order give byte-identical output", () => {
    const first = serializeSnapshot(buildSnapshot(input()));
    const shuffled = serializeSnapshot(
      buildSnapshot(
        input({
          site: reverseKeys(loaded.site),
          pages: reverseKeys([...loaded.pages].reverse()),
          catalog: { services: reverseKeys([...catalog.services].reverse()) },
        }),
      ),
    );
    expect(shuffled).toBe(first);
    expect(serializeSnapshot(buildSnapshot(input()))).toBe(first);
  });

  it("carries the floating contact button and new theme tokens only when a site sets them (P1-19)", () => {
    const plain = buildSnapshot(input());
    expect(plain.site).not.toHaveProperty("floatingContact");
    expect(Object.keys(plain.site.theme.cssVariables)).not.toContain("--section-py");
    const site = {
      ...loaded.site,
      floatingContact: "whatsapp" as const,
      theme: {
        ...loaded.site.theme,
        values: { ...loaded.site.theme.values, density: "airy" as const },
      },
    };
    const set = buildSnapshot(input({ site }));
    expect(set.site.floatingContact).toBe("whatsapp");
    expect(set.site.theme.cssVariables["--section-py"]).toBe("5rem");
  });

  it("keeps site.json's page order whatever order the pages are given in", () => {
    const snapshot = buildSnapshot(input({ pages: [...loaded.pages].reverse() }));
    expect(snapshot.locales.en?.pages.map((page) => page.id)).toEqual(["home", "about", "offers"]);
  });

  it("resolves the site: theme variables, modules, manifest and stamps", () => {
    const snapshot = buildSnapshot(input());
    expect(snapshot.snapshotVersion).toBe(3);
    expect(snapshot.engineVersion).toBe("fd7e95b");
    expect(snapshot.site).toMatchObject({
      slug: "valid-site",
      defaultLocale: "ar",
      canonicalDomain: "sidr.example.ae",
      modules: ["display", "quotes", "services"],
    });
    expect(snapshot.site.theme.cssVariables["--color-primary"]).toBe("#5B3A29");
    expect(snapshot.sections).toEqual(["Gallery@1", "Hero@1", "ServicesGrid@1", "TextBlock@1"]);
  });

  it("omits items, sections and pages missing in Arabic from the Arabic output only", () => {
    const { en, ar } = buildSnapshot(input()).locales;
    expect(en?.pages.map((page) => page.id)).toEqual(["home", "about", "offers"]);
    expect(ar?.pages.map((page) => page.id)).toEqual(["home", "about"]); // offers: no Arabic

    const about = ar?.pages.find((page) => page.id === "about");
    expect(about).toMatchObject({ slug: "من-نحن", nav: "من نحن", seo: { title: "من نحن" } });
    // The English-only text block is gone; the gallery keeps only the image with Arabic alt text.
    expect(about?.content.map((section) => section.props["id"])).toEqual([
      "about-story",
      "about-gallery",
    ]);
    expect(about?.content[1]?.props["images"]).toEqual([
      { src: "/placeholders/shop.svg", alt: "المحل" },
    ]);
    const enAbout = en?.pages.find((page) => page.id === "about");
    expect(enAbout?.content).toHaveLength(3);
    expect((enAbout?.content[1]?.props["images"] as unknown[]).length).toBe(2);
  });

  it("never falls back to English, and leaves out text that is empty in both languages", () => {
    const { ar } = buildSnapshot(input()).locales;
    const hero = ar?.pages[0]?.content[0];
    expect(hero?.props).toEqual({ id: "home-hero", _v: 1, title: "مفصّل على مقاسك" });
    expect(JSON.stringify(ar)).not.toMatch(/Press|Waistcoat|Offers/);
    expect(ar?.profile).toMatchObject({
      name: "خياطة السدر",
      location: { address: "الكرامة، دبي" },
    });
  });

  it("resolves catalog selections per locale, sorted by sort then id", () => {
    const { en, ar } = buildSnapshot(input()).locales;
    expect(en?.catalog.services.map((service) => service.id)).toEqual([id(1), id(2), id(4), id(3)]);
    expect(ar?.catalog.services.map((service) => service.name)).toEqual([
      "بدلة قطعتين",
      "بدلة سهرة",
      "تعديلات",
    ]);
    const [, featured, suits] = en?.pages[0]?.content ?? [];
    expect(featured?.catalog).toEqual({ services: [id(1), id(3)] });
    expect(suits?.catalog).toEqual({ services: [id(1), id(2), id(4)] });
    expect(ar?.pages[0]?.content[2]?.catalog).toEqual({ services: [id(1), id(4)] });
    // Selection rules stay in props; the design never holds catalog rows.
    expect(suits?.props["source"]).toEqual({ category: "suits" });
  });

  it("resolves service details per locale: a missing detail hides only that element", () => {
    const detailed: CatalogInput = {
      services: [
        {
          id: id(5),
          name: { en: "Hemming", ar: "تقصير" },
          description: { en: "Trousers and sleeves." },
          priceLabel: { en: "From AED 30", ar: "ابتداءً من 30 د.إ" },
          photo: { id: id(6), alt: { en: "A tape measure" }, focal: { x: 0.25, y: 0.75 } },
          category: null,
          featured: false,
          sort: 1,
        },
        {
          id: id(7),
          name: { en: "Pressing", ar: "كي" },
          description: null,
          priceLabel: null,
          photo: { id: id(8), alt: null, focal: { x: 0.5, y: 0.5 } },
          category: null,
          featured: false,
          sort: 2,
        },
      ],
    };
    const { en, ar } = buildSnapshot(input({ catalog: detailed })).locales;
    expect(en?.catalog.services[0]).toEqual({
      id: id(5),
      slug: id(5),
      name: "Hemming",
      description: "Trousers and sleeves.",
      priceLabel: "From AED 30",
      photo: { photoId: id(6), alt: "A tape measure", focal: { x: 0.25, y: 0.75 } },
      category: null,
      featured: false,
      sort: 1,
    });
    // No Arabic description or alt text: the service stays, without them, never in English.
    expect(ar?.catalog.services[0]).toEqual({
      id: id(5),
      slug: id(5),
      name: "تقصير",
      priceLabel: "ابتداءً من 30 د.إ",
      category: null,
      featured: false,
      sort: 1,
    });
    // Alt text in neither language: a decorative photo (no alt), shown in both.
    expect(ar?.catalog.services[1]?.photo).toEqual({ photoId: id(8), focal: { x: 0.5, y: 0.5 } });
    expect(en?.catalog.services[1]).not.toHaveProperty("description");
  });

  it("accepts the P0-05 catalog shape (id, name, sort and the selection fields only)", () => {
    const { en } = buildSnapshot(input()).locales;
    expect(en?.catalog.services[0]).toEqual({
      id: id(1),
      slug: id(1),
      name: "Two-piece suit",
      category: "suits",
      featured: true,
      sort: 1,
    });
  });

  it("excludes unpublished locales: draft English, and Arabic that is not reviewed", () => {
    const arUnreviewed = withLocales({
      default: "ar",
      en: { status: "ready" },
      ar: { status: "ready", reviewed: false },
    });
    const snapshot = buildSnapshot(input({ site: arUnreviewed }));
    expect(Object.keys(snapshot.locales)).toEqual(["en"]);
    expect(snapshot.site.defaultLocale).toBe("en");

    const enDraft = withLocales({
      default: "en",
      en: { status: "draft" },
      ar: { status: "ready", reviewed: true },
    });
    expect(Object.keys(buildSnapshot(input({ site: enDraft })).locales)).toEqual(["ar"]);
  });

  it("refuses a published locale without the site name or a home page, rather than hiding it", () => {
    const noArabicName = {
      ...loaded.site,
      profile: { ...loaded.site.profile, name: { en: "Sidr" } },
    };
    expect(() => buildSnapshot(input({ site: noArabicName }))).toThrow(
      'locale "ar" is published but has no site name',
    );
    const pages = loaded.pages.map((page) =>
      page.id === "home" ? { ...page, slug: { en: "" } } : page,
    );
    expect(() => buildSnapshot(input({ pages }))).toThrow(
      'locale "ar" is published but has no home page',
    );

    const nothing = withLocales({
      default: "en",
      en: { status: "draft" },
      ar: { status: "draft", reviewed: false },
    });
    expect(() => buildSnapshot(input({ site: nothing }))).toThrow(SnapshotError);
  });

  it("leaves a page out of a locale where its SEO title is blank", () => {
    const pages = loaded.pages.map((page) =>
      page.id === "about"
        ? { ...page, seo: { ...page.seo, ar: { title: "  ", description: "" } } }
        : page,
    );
    const { ar } = buildSnapshot(input({ pages })).locales;
    expect(ar?.pages.map((page) => page.id)).toEqual(["home"]);
  });

  it("refuses two pages with the same slug in a locale, and duplicate service ids", () => {
    const pages = loaded.pages.map((page) =>
      page.id === "offers" ? { ...page, slug: { en: "about" } } : page,
    );
    expect(() => buildSnapshot(input({ pages }))).toThrow(/slug\.en "about" is used twice/);
    const [first] = catalog.services;
    if (!first) throw new Error("catalog fixture has services");
    expect(() =>
      buildSnapshot(input({ catalog: { services: [...catalog.services, first] } })),
    ).toThrow("service ids must be unique");
  });

  it("leaves no bilingual objects anywhere in the output", () => {
    const snapshot = buildSnapshot(input());
    const bilingual: string[] = [];
    JSON.parse(serializeSnapshot(snapshot), (key, value: unknown) => {
      if (typeof value === "object" && value !== null && ("en" in value || "ar" in value)) {
        if (key !== "locales") bilingual.push(key);
      }
      return value;
    });
    expect(bilingual).toEqual([]);
  });

  it("refuses sections that were not upgraded, missing pages and an empty engine version", () => {
    const heroV2 = createSectionRegistry([{ type: "Hero", version: 2 }], { allowUnknown: true });
    expect(() => buildSnapshot(input({ sectionRegistry: heroV2 }))).toThrow(
      /Hero is at _v 1, expected 2/,
    );
    expect(() => buildSnapshot(input({ pages: loaded.pages.slice(1) }))).toThrow(
      /lists page "home"/,
    );
    expect(() => buildSnapshot(input({ engineVersion: " " }))).toThrow(/engineVersion/);
  });

  it("refuses an unknown catalog selection rule", () => {
    const [home, ...rest] = loaded.pages;
    if (!home) throw new Error("fixture has a home page");
    const bad = {
      ...home,
      puck: {
        ...home.puck,
        content: [{ type: "ServicesGrid", props: { id: "g", _v: 1, source: "cheapest" } }],
      },
    };
    expect(() => buildSnapshot(input({ pages: [bad, ...rest] }))).toThrow(/source must be/);
  });
});

describe("resolveLocalized", () => {
  const value = (v: unknown) => ({ kind: "value", value: v });

  it("fails closed: non-string values count as missing, and other keys are refused", () => {
    // `ar: null` is missing Arabic, so the item is dropped; English never comes through.
    expect(resolveLocalized([{ title: { en: "Hello", ar: null } }], "ar")).toEqual(value([]));
    expect(resolveLocalized({ title: { en: "Hello", ar: 5 } }, "ar")).toEqual({ kind: "dropped" });
    expect(() =>
      resolveLocalized({ title: { en: "Book", ar: "احجز", href: "/x" } }, "ar", "pages/home.json"),
    ).toThrow("pages/home.json.title: bilingual text has other keys (href)");
  });

  it("says whether text was kept, dropped or absent", () => {
    expect(resolveLocalized({ en: "A", ar: "ب" }, "ar")).toEqual(value("ب"));
    expect(resolveLocalized({ en: "A" }, "ar")).toEqual({ kind: "dropped" });
    expect(resolveLocalized({ en: " ", ar: "" }, "ar")).toEqual({ kind: "absent" });
    expect(resolveLocalized({ props: {}, list: [] }, "ar")).toEqual(value({ props: {}, list: [] }));
    expect(resolveLocalized([{ t: { en: "x" } }, { t: { en: "y", ar: "ص" } }], "ar")).toEqual(
      value([{ t: "ص" }]),
    );
  });
});

describe("checkLocalizedText", () => {
  it("reports bilingual text with other keys, and nothing for valid text", () => {
    expect(checkLocalizedText({ t: { en: "x", note: "y" } }, "pages/a.json")).toEqual([
      "pages/a.json.t: bilingual text has other keys (note)",
    ]);
    expect(checkLocalizedText({ t: { en: "x", ar: "ص" } }, "pages/a.json")).toEqual([]);
  });
});

describe("publishedLocales", () => {
  it("publishes Arabic only when ready and reviewed", () => {
    expect(
      publishedLocales({
        default: "en",
        en: { status: "ready" },
        ar: { status: "ready", reviewed: true },
      }),
    ).toEqual(["en", "ar"]);
    expect(
      publishedLocales({
        default: "en",
        en: { status: "ready" },
        ar: { status: "draft", reviewed: true },
      }),
    ).toEqual(["en"]);
  });
});

describe("localizeSection", () => {
  const registry = createSectionRegistry([
    { type: "Hero", version: 1, optionalText: ["subtitle"] },
    { type: "Columns", version: 1, slots: ["items"] },
  ]);
  const hero = (props: Record<string, unknown>) => ({
    type: "Hero",
    props: { id: "h", _v: 1, ...props },
  });

  it("hides only the element when optional text is missing in a locale", () => {
    const section = hero({ title: { en: "Hi", ar: "مرحبا" }, subtitle: { en: "English only" } });
    expect(localizeSection(section, "ar", registry)).toEqual({
      type: "Hero",
      props: { id: "h", _v: 1, title: "مرحبا" },
    });
    expect(localizeSection(section, "en", registry)?.props["subtitle"]).toBe("English only");
  });

  it("hides the whole section when required text is missing in a locale", () => {
    expect(localizeSection(hero({ title: { en: "Hi" } }), "ar", registry)).toBeNull();
  });

  it("localizes slot children one by one", () => {
    const columns = {
      type: "Columns",
      props: {
        id: "c",
        _v: 1,
        items: [hero({ title: { en: "One", ar: "واحد" } }), hero({ title: { en: "Two" } })],
      },
    };
    const ar = localizeSection(columns, "ar", registry);
    expect(ar?.props["items"]).toEqual([
      { type: "Hero", props: { id: "h", _v: 1, title: "واحد" } },
    ]);
  });
});
