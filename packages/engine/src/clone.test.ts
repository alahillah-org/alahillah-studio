import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  catalogSeedFromRows,
  customerPhotoIds,
  PLACEHOLDER_PHOTO,
  PLACEHOLDER_PRICE,
  PLACEHOLDER_PROFILE,
  siteFromTemplate,
  templateFromSite,
  withNewSectionIds,
} from "./clone.ts";
import { loadSite, loadTemplate, validateSite, validateTemplate } from "./loader.ts";
import { canonicalJson } from "./canonical-json.ts";
import { catalogSeed, type PageFile } from "./schemas.ts";
import { createSectionRegistry } from "./upgrades.ts";

const FIXTURES = join(import.meta.dirname, "..", "fixtures");
const registry = createSectionRegistry([{ type: "Columns", version: 1, slots: ["items"] }], {
  allowUnknown: true,
});
const counter = () => {
  let n = 0;
  return () => `new-${++n}`;
};
const site = loadSite(join(FIXTURES, "sites", "valid-site"), { sectionRegistry: registry });
const template = loadTemplate(join(FIXTURES, "templates", "starter"), {
  sectionRegistry: registry,
});

describe("withNewSectionIds", () => {
  it("renews every section id, slot children included, and leaves the input alone", () => {
    const page: PageFile = {
      id: "home",
      slug: { en: "" },
      nav: { en: "Home" },
      seo: { en: { title: "Home", description: "" } },
      puck: {
        root: {},
        content: [
          {
            type: "Columns",
            props: { id: "a", _v: 1, items: [{ type: "Hero", props: { id: "b", _v: 1 } }] },
          },
        ],
      },
    };
    const [copy] = withNewSectionIds([page], registry, counter());
    expect(copy?.puck.content[0]?.props).toEqual({
      id: "new-1",
      _v: 1,
      items: [{ type: "Hero", props: { id: "new-2", _v: 1 } }],
    });
    expect(page.puck.content[0]?.props["id"]).toBe("a");
  });
});

describe("siteFromTemplate (plan §14.1)", () => {
  const input = {
    slug: "bright-clean",
    companyId: "7d3f0c52-1b8e-4a61-9c3e-2f4b5a6d7e80",
    provenance: { template: "starter", commit: "3aadd82" },
    name: { en: "Bright Clean", ar: "برايت كلين" },
    defaultLocale: "ar" as const,
    phone: "+971 4 123 4567",
    modules: { display: { enabled: true }, services: { enabled: true } },
  };

  it("makes a valid draft site with the customer's details and new section ids", () => {
    const result = siteFromTemplate(template, input, registry, counter());
    const valid = validateSite("/sites/bright-clean", result.site, result.pages, registry);
    expect(valid.site).toMatchObject({
      slug: "bright-clean",
      status: "draft",
      companyId: input.companyId,
      provenance: input.provenance,
      profile: { name: input.name, phone: "+971 4 123 4567" },
      locales: { default: "ar", en: { status: "draft" }, ar: { status: "draft", reviewed: false } },
      domains: { production: [], canonical: null },
    });
    expect(result.pages[0]?.puck.content[0]?.props["id"]).toBe("new-1");
  });

  it("copies the floating contact button setting, and leaves it off when the template has none (P1-19)", () => {
    expect(siteFromTemplate(template, input, registry, counter()).site).not.toHaveProperty(
      "floatingContact",
    );
    const withButton = {
      ...template,
      template: { ...template.template, floatingContact: "both" as const },
    };
    expect(siteFromTemplate(withButton, input, registry, counter()).site.floatingContact).toBe(
      "both",
    );
  });
});

describe("templateFromSite (plan §14.2, acceptance criterion 3)", () => {
  const input = {
    template: "cleaning",
    category: "cleaning",
    title: { en: "Cleaning", ar: "التنظيف" },
    description: { en: "For cleaning companies", ar: "لشركات التنظيف" },
  };

  it("keeps the floating contact button setting (P1-19)", () => {
    const withButton = { ...site, site: { ...site.site, floatingContact: "whatsapp" as const } };
    expect(templateFromSite(withButton, input, registry, counter()).template.floatingContact).toBe(
      "whatsapp",
    );
  });

  it("keeps the design but none of the customer: no company, domains, emails or contacts", () => {
    const result = templateFromSite(site, input, registry, counter());
    validateTemplate("/templates/cleaning", result.template, result.pages, registry);
    const output = canonicalJson(result);
    expect(output).not.toContain(site.site.companyId ?? "never");
    for (const domain of site.site.domains.production) expect(output).not.toContain(domain);
    expect(output).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/); // no email addresses
    expect(output).not.toContain("+971");
    expect(result.template.profile).toEqual(PLACEHOLDER_PROFILE);
    expect(result.template).not.toHaveProperty("companyId");
    expect(result.template).not.toHaveProperty("domains");
    expect(result.template.theme).toEqual(site.site.theme);
  });

  it("replaces the customer's photos with placeholders, slot children included (security H1)", () => {
    const photo = (photoId: string) => ({ photoId, alt: { en: "x", ar: "س" } });
    const customer = "0b6f9e2a-1c3d-4e5f-8a9b-0c1d2e3f4a5b";
    const pages = site.pages.map((page, index) =>
      index === 0
        ? {
            ...page,
            puck: {
              ...page.puck,
              content: [
                ...page.puck.content,
                {
                  type: "Columns",
                  props: {
                    id: "cols",
                    _v: 1,
                    items: [{ type: "Hero", props: { id: "h", _v: 1, image: photo(customer) } }],
                  },
                },
                { type: "Hero", props: { id: "h2", _v: 1, image: photo("placeholder:hero") } },
              ],
            },
          }
        : page,
    );
    const result = templateFromSite({ site: site.site, pages }, input, registry, counter());
    expect(canonicalJson(result)).not.toContain(customer);
    expect(customerPhotoIds(result.pages)).toEqual([]);
    expect(canonicalJson(result)).toContain('"photoId": "placeholder:hero"');
    expect(canonicalJson(result)).toContain(`"photoId": "${PLACEHOLDER_PHOTO}"`);
    // A template that still points at a customer's photo is refused when used.
    const tampered = { template: result.template, pages: pages as PageFile[] };
    expect(() =>
      siteFromTemplate(
        tampered,
        {
          slug: "x",
          companyId: "7d3f0c52-1b8e-4a61-9c3e-2f4b5a6d7e80",
          provenance: { template: "cleaning", commit: null },
          name: { en: "X", ar: "س" },
          defaultLocale: "en",
          modules: {},
        },
        registry,
      ),
    ).toThrow(customer);
  });

  it("exports the catalog with placeholder prices and no descriptions", () => {
    const seed = catalogSeedFromRows([
      {
        name: { en: "Deep cleaning", ar: "تنظيف عميق" },
        categoryName: { en: "Home", ar: "المنزل" },
        priceLabel: { en: "From AED 350", ar: "ابتداءً من 350 د.إ" },
        featured: true,
        sort: 20,
      },
      {
        name: { en: "Deep cleaning", ar: "تنظيف عميق للمكاتب" },
        categoryName: { en: "Home", ar: "المنزل" },
        priceLabel: null,
        featured: false,
        sort: 10,
      },
    ]);
    expect(catalogSeed.parse(seed)).toEqual(seed);
    expect(seed.sample).toBe(true);
    expect(JSON.stringify(seed)).not.toMatch(/350|AED|د\.إ/);
    expect(seed.categories).toEqual([{ id: "home", name: { en: "Home", ar: "المنزل" } }]);
    expect(seed.services.map((s) => [s.id, s.sort, s.priceLabel])).toEqual([
      ["deep-cleaning", 1, undefined],
      ["deep-cleaning-2", 2, PLACEHOLDER_PRICE],
    ]);
  });

  it("marks a seed as sample data, and only with true (P1-15)", () => {
    const base = { catalogFormat: 1, categories: [], services: [] };
    expect(catalogSeed.parse({ ...base, sample: true }).sample).toBe(true);
    expect(catalogSeed.parse(base)).not.toHaveProperty("sample");
    expect(catalogSeed.safeParse({ ...base, sample: false }).success).toBe(false);
  });
});
