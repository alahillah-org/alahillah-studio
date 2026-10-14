import { describe, expect, it } from "vitest";
import { checkDesign, passesChecks, type Check, type CheckInput } from "./checks.ts";
import type { PageFile, SiteFile } from "./schemas.ts";
import { createSectionRegistry } from "./upgrades.ts";

const registry = createSectionRegistry(
  [
    { type: "Header", version: 1 },
    { type: "Hero", version: 1, optionalText: ["subtitle", "image"] },
    { type: "FAQ", version: 1 },
    { type: "Columns", version: 1, slots: ["left"] },
    { type: "ServicesGrid", version: 1 },
    { type: "Footer", version: 1 },
  ],
  { allowUnknown: true },
);

const site: SiteFile = {
  schemaVersion: 1,
  slug: "bright-clean",
  companyId: null,
  status: "draft",
  provenance: { template: null, commit: null },
  profile: { name: { en: "Bright", ar: "برايت" }, hours: [], location: {}, social: {} },
  theme: {
    tokenSchemaVersion: 1,
    preset: "fresh-blue",
    values: {
      primary: "#173B57",
      accent: "#D5A021",
      fontPair: "alexandria-noto-kufi",
      radius: "rounded",
    },
  },
  modules: { services: { enabled: false } },
  locales: { default: "en", en: { status: "ready" }, ar: { status: "draft", reviewed: false } },
  domains: { production: [], canonical: null },
  pages: ["home", "about"],
};

const section = (type: string, id: string, props: Record<string, unknown> = {}) => ({
  type,
  props: { id, _v: 1, ...props },
});
const seo = (title: string, description = "A clear description of the page.") => ({
  title,
  description,
});

function page(id: string, overrides: Partial<PageFile> = {}): PageFile {
  return {
    id,
    slug: { en: id === "home" ? "" : id, ar: id === "home" ? "" : id },
    nav: { en: id, ar: "صفحة" },
    seo: { en: seo("Title"), ar: seo("عنوان", "وصف واضح للصفحة.") },
    puck: {
      root: {},
      content: [
        section("Header", `${id}-header`),
        section("Hero", `${id}-hero`, { title: { en: "Hello", ar: "مرحبا" } }),
        section("Footer", `${id}-footer`),
      ],
    },
    ...overrides,
  };
}

const input = (pages: PageFile[], extra: Partial<CheckInput> = {}): CheckInput => ({
  site,
  pages,
  registry,
  requiresModules: (type) => (type === "ServicesGrid" ? ["services"] : []),
  enabledModules: new Set(["business-display"]),
  pinned: { first: "Header", last: "Footer" },
  ...extra,
});

const codes = (checks: Check[]) =>
  checks.map((check) =>
    [check.level, check.code, check.pageId ?? "site", check.locale ?? "-"].join(" "),
  );

describe("checkDesign (P1-09 Checks panel)", () => {
  it("passes a complete bilingual site", () => {
    const checks = checkDesign(input([page("home"), page("about")]));
    expect(checks).toEqual([]);
    expect(passesChecks(checks)).toBe(true);
  });

  it("flags a section hidden on the Arabic page, and the parts Arabic hides", () => {
    const about = page("about");
    about.puck.content[1] = section("Hero", "about-hero", {
      title: { en: "Hello" },
      subtitle: { en: "More" },
    });
    about.puck.content.splice(
      2,
      0,
      section("Hero", "about-hero-2", { title: { en: "Hi", ar: "أهلا" }, subtitle: { en: "x" } }),
      section("FAQ", "about-faq", {
        items: [
          { id: "a", q: { en: "Q1", ar: "س1" } },
          { id: "b", q: { en: "Q2" } },
        ],
      }),
    );
    const checks = checkDesign(input([page("home"), about]));
    expect(checks).toEqual([
      expect.objectContaining({
        level: "warning",
        code: "section-text-missing",
        sectionId: "about-hero",
        locale: "ar",
      }),
      expect.objectContaining({
        code: "section-text-partial",
        sectionId: "about-hero-2",
        locale: "ar",
        detail: "subtitle",
      }),
      expect.objectContaining({
        code: "section-text-partial",
        sectionId: "about-faq",
        locale: "ar",
        detail: "items",
      }),
    ]);
    expect(passesChecks(checks)).toBe(true); // hiding is allowed (ADR-0007), so it only warns
  });

  it("blocks a duplicate slug in one language", () => {
    const about = page("about", { slug: { en: "about", ar: "" } });
    expect(codes(checkDesign(input([page("home"), about])))).toEqual([
      "blocking duplicate-slug about ar",
    ]);
  });

  it("warns on a missing SEO description; a ready language without an SEO title blocks", () => {
    const about = page("about", { seo: { en: seo("About", ""), ar: seo("من نحن") } });
    const noTitle = page("about", { seo: { ar: seo("من نحن") } });
    expect(codes(checkDesign(input([page("home"), about])))).toEqual([
      "warning seo-description-missing about en",
    ]);
    expect(codes(checkDesign(input([page("home"), noTitle])))).toEqual([
      "blocking page-hidden about en",
    ]);
  });

  it("lets a page stay out of the menu in both languages (P1-15 regression)", () => {
    // The snapshot publishes a page without a menu name (a service template, a landing page): it
    // is only hidden when one language has a menu name and the other lacks it.
    const service = page("service", { nav: {} });
    const ready: SiteFile = {
      ...site,
      pages: ["home", "service"],
      locales: { ...site.locales, ar: { status: "ready", reviewed: true } },
    };
    expect(codes(checkDesign(input([page("home"), service], { site: ready })))).toEqual([]);
    const blank = page("service", { nav: { en: " ", ar: " " } });
    expect(codes(checkDesign(input([page("home"), blank], { site: ready })))).toEqual([]);
    const enOnly = page("service", { nav: { en: "Service" } });
    expect(codes(checkDesign(input([page("home"), enOnly], { site: ready })))).toEqual([
      "blocking page-hidden service ar",
    ]);
  });

  it("flags long SEO text against the search-result hints", () => {
    const about = page("about", {
      seo: { en: seo("T".repeat(61), "d".repeat(161)), ar: seo("عنوان", "وصف") },
    });
    expect(codes(checkDesign(input([page("home"), about])))).toEqual([
      "warning seo-description-long about en",
      "warning seo-title-long about en",
    ]);
  });

  it("blocks sections whose module is off, broken page links and misplaced header or footer", () => {
    const home = page("home");
    home.puck.content = [
      section("Hero", "h-hero", {
        title: { en: "Hi", ar: "أهلا" },
        primaryAction: { label: { en: "Go", ar: "اذهب" }, kind: "page", pageId: "offers" },
      }),
      section("Header", "h-header"),
      section("ServicesGrid", "h-grid", { source: "featured" }),
      section("Footer", "h-footer"),
    ];
    expect(codes(checkDesign(input([home, page("about")])))).toEqual([
      "blocking broken-link home -",
      "blocking module-required home -",
      // The Header is second; the Footer is still last.
      "blocking pinned-position home -",
    ]);
  });

  it("checks sections inside slots, and photos without alt text per language", () => {
    const home = page("home");
    home.puck.content.splice(
      1,
      0,
      section("Columns", "cols", {
        left: [
          section("Hero", "inner", {
            title: { en: "Inner", ar: "داخلي" },
            image: { photoId: "placeholder:about", alt: { en: "A shop" } },
          }),
        ],
      }),
    );
    const checks = checkDesign(input([home, page("about")]));
    expect(checks).toEqual([
      expect.objectContaining({
        code: "section-text-partial",
        sectionId: "inner",
        detail: "image",
      }),
      expect.objectContaining({ code: "photo-alt-missing", sectionId: "inner", locale: "ar" }),
    ]);
  });

  it("blocks a ready language without a home page", () => {
    const ready = {
      ...site,
      locales: { ...site.locales, ar: { status: "ready" as const, reviewed: true } },
    };
    const home = page("home", { slug: { en: "" } });
    const checks = checkDesign(input([home, page("about")], { site: ready }));
    expect(codes(checks)).toContain("blocking home-missing site ar");
    expect(codes(checks)).toContain("blocking page-hidden home ar");
  });
  it("blocks a link button without a safe https address (P1-17)", () => {
    const home = page("home");
    const link = (url?: string) => ({
      label: { en: "Demo", ar: "عرض" },
      kind: "link",
      ...(url === undefined ? {} : { url }),
    });
    home.puck.content.splice(
      1,
      1,
      section("Hero", "ok", {
        title: { en: "A", ar: "أ" },
        primaryAction: link("https://a.example"),
      }),
      section("Hero", "none", { title: { en: "B", ar: "ب" }, primaryAction: link() }),
      section("Hero", "http", {
        title: { en: "C", ar: "ج" },
        primaryAction: link("http://a.example"),
      }),
      section("Hero", "js", {
        title: { en: "D", ar: "د" },
        primaryAction: link("javascript:alert(1)"),
      }),
    );
    const checks = checkDesign(input([home, page("about")]));
    expect(checks.filter((check) => check.code === "link-invalid")).toEqual([
      expect.objectContaining({ level: "blocking", sectionId: "none", detail: "" }),
      expect.objectContaining({ level: "blocking", sectionId: "http", detail: "http://a.example" }),
      expect.objectContaining({
        level: "blocking",
        sectionId: "js",
        detail: "javascript:alert(1)",
      }),
    ]);
    expect(passesChecks(checks)).toBe(false);
  });

  it("blocks a website address left on a button that doesn't open a link (P1-17)", () => {
    const home = page("home");
    home.puck.content.splice(
      1,
      1,
      section("Hero", "left", {
        title: { en: "A", ar: "أ" },
        primaryAction: {
          label: { en: "Call", ar: "اتصل" },
          kind: "call",
          url: "https://a.example",
        },
        secondaryAction: { label: { en: "Mail", ar: "بريد" }, kind: "email", url: "" },
      }),
    );
    expect(
      checkDesign(input([home, page("about")])).filter((check) => check.code.startsWith("link-")),
    ).toEqual([
      expect.objectContaining({
        level: "blocking",
        code: "link-unused",
        detail: "https://a.example",
      }),
    ]);
  });

  it("blocks an uploaded photo that isn't the company's; placeholders always pass (P1-17)", () => {
    const own = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
    const other = "7a2b3c4d-5e6f-4a70-9b8c-0d1e2f3a4b5c";
    const photo = (photoId: string) => ({ photoId, alt: { en: "A photo", ar: "صورة" } });
    const home = page("home");
    home.puck.content.splice(
      1,
      1,
      section("Hero", "own", { title: { en: "A", ar: "أ" }, image: photo(own) }),
      section("Hero", "other", { title: { en: "B", ar: "ب" }, image: photo(other) }),
      section("Hero", "ph", { title: { en: "C", ar: "ج" }, image: photo("placeholder:about") }),
    );
    const pages = [home, page("about")];
    expect(
      checkDesign(input(pages, { companyPhotoIds: new Set([own]) })).filter(
        (check) => check.code === "photo-not-company",
      ),
    ).toEqual([expect.objectContaining({ level: "blocking", sectionId: "other", detail: other })]);
    // A site without a company (no photos at all): every uploaded photo blocks.
    expect(
      checkDesign(input(pages, { companyPhotoIds: new Set() }))
        .filter((check) => check.code === "photo-not-company")
        .map((check) => check.sectionId),
    ).toEqual(["own", "other"]);
    // Callers without the company's photo list don't check ownership.
    expect(checkDesign(input(pages)).some((check) => check.code === "photo-not-company")).toBe(
      false,
    );
  });

  it("blocks template placeholder text past draft, and placeholder photos from approval (P1-19)", () => {
    const leftover = page("home", {
      seo: { en: seo("Home · Your business"), ar: seo("الرئيسية · نشاطك التجاري") },
    });
    leftover.puck.content[1] = section("Hero", "home-hero", {
      title: { en: "Hello", ar: "مرحبا" },
      image: {
        photoId: "placeholder:hero",
        alt: {
          en: "Sample photo, to be replaced with your own",
          ar: "صورة نموذجية تُستبدل بصورتك",
        },
      },
    });
    const draft = checkDesign(input([leftover, page("about")]));
    expect(draft.filter((check) => check.code === "placeholder-content")).toEqual([]);

    const demo = checkDesign(
      input([leftover, page("about")], { site: { ...site, status: "demo" } }),
    );
    const found = demo
      .filter((check) => check.code === "placeholder-content")
      .map((check) => `${check.level} ${check.detail}`);
    expect(found).toEqual([
      "blocking Your business",
      "blocking نشاطك التجاري",
      // On a demo the placeholder photos and their template caption are expected.
      "warning placeholder photo",
      "warning Sample photo, to be replaced with your own",
    ]);

    const approved = checkDesign(
      input([leftover, page("about")], {
        site: { ...site, status: "approved", companyId: "0b6f0000-0000-4000-8000-000000000000" },
      }),
    );
    expect(
      approved.some((check) => check.detail === "placeholder photo" && check.level === "blocking"),
    ).toBe(true);
  });

  it("warns about sample reviews or figures on a demo, and blocks them from approval (P1-19)", () => {
    const home = page("home");
    home.puck.content.splice(1, 0, section("Testimonials", "reviews", { sample: true }));
    const level = (status: "demo" | "approved") =>
      checkDesign(
        input([home, page("about")], {
          site: { ...site, status, companyId: "0b6f0000-0000-4000-8000-000000000000" },
        }),
      ).find((check) => check.detail === "sample content")?.level;
    expect(level("demo")).toBe("warning");
    expect(level("approved")).toBe("blocking");
  });

  it("never flags ordinary copy that happens to say 'your business' (code review P1-19)", () => {
    const home = page("home", {
      seo: { en: seo("Grow your business · Palm"), ar: seo("نساعدك على تنمية نشاطك التجاري") },
    });
    home.puck.content[1] = section("Hero", "home-hero", {
      title: {
        en: "Your business deserves a spotless office",
        ar: "نشاطك التجاري يستحق مكتبًا نظيفًا",
      },
    });
    const checks = checkDesign(
      input([home, page("about")], {
        site: { ...site, status: "approved", companyId: "0b6f0000-0000-4000-8000-000000000000" },
      }),
    );
    expect(checks.filter((check) => check.code === "placeholder-content")).toEqual([]);
  });

  it("warns when the text over a primary-colour section's mark would drop below AA", () => {
    const hero = (props: Record<string, unknown>) =>
      page("home", {
        puck: {
          root: {},
          content: [
            section("Header", "home-header"),
            section("Hero", "home-hero", { title: { en: "Hello", ar: "مرحبا" }, ...props }),
            section("Footer", "home-footer"),
          ],
        },
      });
    const mark = { photoId: "placeholder:hero", alt: { en: "", ar: "" } };
    const findings = (primary: string, props: Record<string, unknown>) =>
      checkDesign(
        input([hero(props), page("about")], {
          site: { ...site, theme: { ...site.theme, values: { ...site.theme.values, primary } } },
        }),
      ).filter((check) => check.code === "mark-contrast");
    // #2563EB passes the theme (5.2:1 on white) but falls to 4.3:1 under a white mark at 10%.
    expect(findings("#2563EB", { background: "primary", mark })).toEqual([
      {
        level: "warning",
        code: "mark-contrast",
        pageId: "home",
        sectionId: "home-hero",
        sectionType: "Hero",
        detail: "4.3",
      },
    ]);
    // Al Ahillah's indigo keeps 6.0:1; a mark without the primary background is never drawn.
    expect(findings("#3D2BFF", { background: "primary", mark })).toEqual([]);
    expect(findings("#2563EB", { mark })).toEqual([]);
    // Over a background photo the Hero draws no mark, so nothing to warn about.
    const image = { photoId: "placeholder:hero", alt: { en: "A flat", ar: "شقة" } };
    expect(
      findings("#2563EB", { variant: "background", image, background: "primary", mark }),
    ).toEqual([]);
  });
});
