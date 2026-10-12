// The template library (P1-15): every folder in templates/ loads through the full pipeline with the
// real section registry and passes the studio's Checks panel with both languages ready, so a site
// made from it starts with no missing Arabic, every SEO field filled and nothing blocking.
import { checkDesign, siteFromTemplate, type SiteFile } from "@alahillah/engine";
import { loadTemplate, type LoadedTemplate } from "@alahillah/engine/node";
import { MODULE_KEYS, MODULES, WEBSITE_TYPES } from "@alahillah/modules";
import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getSection, sectionRegistry } from "./registry.ts";

const TEMPLATES = path.resolve(import.meta.dirname, "../../../templates");
const names = readdirSync(TEMPLATES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
const loaded = new Map<string, LoadedTemplate>(
  names.map((name) => [name, loadTemplate(path.join(TEMPLATES, name), { sectionRegistry })]),
);
const template = (name: string) => {
  const found = loaded.get(name);
  if (found === undefined) throw new Error(`templates/${name} is missing`);
  return found;
};

/**
 * The site "Use template" makes from a template (the engine's own siteFromTemplate, with sample
 * customer details), with both languages marked ready to publish.
 */
function asReadySite(loadedTemplate: LoadedTemplate): SiteFile {
  const { site } = siteFromTemplate(
    loadedTemplate,
    {
      slug: loadedTemplate.template.template,
      companyId: "6067ce90-0890-4dc2-a084-7e143e128291",
      provenance: { template: loadedTemplate.template.template, commit: null },
      name: { en: "Palm Services", ar: "بالم للخدمات" },
      defaultLocale: "en",
      phone: "+971 4 123 4567",
      whatsapp: "+971 50 123 4567",
      email: "hello@example.com",
      modules: loadedTemplate.template.modules,
    },
    sectionRegistry,
  );
  return {
    ...site,
    locales: { default: "en", en: { status: "ready" }, ar: { status: "ready", reviewed: true } },
  };
}

function enabledModules(modules: SiteFile["modules"]): Set<string> {
  return new Set(
    MODULE_KEYS.filter((key) => MODULES[key].alwaysOn === true || modules[key]?.enabled === true),
  );
}

const websiteType = (modules: SiteFile["modules"]) =>
  Object.entries(WEBSITE_TYPES).find(
    ([, type]) =>
      [...type.modules].sort().join() ===
      Object.keys(modules)
        .filter((key) => modules[key]?.enabled)
        .sort()
        .join(),
  )?.[0];

describe("template library (P1-15)", () => {
  it("has Base, Services and Cleaning", () => {
    expect(names).toEqual(expect.arrayContaining(["base", "cleaning", "services"]));
  });

  it.each(names)("templates/%s passes the Checks panel with no findings", (name) => {
    const loadedTemplate = template(name);
    const site = asReadySite(loadedTemplate);
    const checks = checkDesign({
      site,
      pages: loadedTemplate.pages,
      registry: sectionRegistry,
      requiresModules: (type) => getSection(type)?.requiresModules ?? [],
      enabledModules: enabledModules(site.modules),
      pinned: { first: "Header", last: "Footer" },
    });
    expect(checks).toEqual([]);
  });

  it.each(names)("templates/%s has the pages and website type its kind needs", (name) => {
    const { template: file } = template(name);
    expect(file.template).toBe(name);
    expect(file.pages).toEqual(expect.arrayContaining(["home", "about", "services", "contact"]));
    const type = websiteType(file.modules);
    expect(type === "business-display" || type === "services").toBe(true);
    // A services site gets a page for each service; a business display has no catalog sections.
    const types = loaded
      .get(name)
      ?.pages.flatMap((page) => page.puck.content.map((section) => section.type));
    expect(types?.includes("ServiceDetail")).toBe(type === "services");
  });

  it.each(names)("templates/%s has a bilingual sample catalog of 6 to 10 services", (name) => {
    const seed = template(name).catalogSeed;
    expect(seed?.sample).toBe(true);
    const services = seed?.services ?? [];
    expect(services.length).toBeGreaterThanOrEqual(6);
    expect(services.length).toBeLessThanOrEqual(10);
    const categories = new Set(seed?.categories.map((category) => category.id));
    for (const category of seed?.categories ?? []) {
      expect(category.name.en?.trim()).toBeTruthy();
      expect(category.name.ar?.trim()).toBeTruthy();
    }
    for (const service of services) {
      for (const text of [service.name, service.description, service.priceLabel]) {
        expect(text?.en?.trim(), `${service.id}`).toBeTruthy();
        expect(text?.ar?.trim(), `${service.id}`).toBeTruthy();
      }
      expect(categories.has(service.category ?? ""), `${service.id} category`).toBe(true);
    }
    expect(services.some((service) => service.featured)).toBe(true);
  });

  it("gives each template its own theme preset and font pair", () => {
    const themes = [...loaded.values()].map(({ template: file }) => file.theme);
    expect(new Set(themes.map((theme) => theme.preset)).size).toBe(themes.length);
    expect(new Set(themes.map((theme) => theme.values.fontPair)).size).toBe(themes.length);
  });

  it("uses only template placeholder photos", () => {
    for (const { pages } of loaded.values()) {
      const photoIds = JSON.stringify(pages).match(/"photoId":"[^"]*"/g) ?? [];
      for (const id of photoIds) expect(id).toMatch(/"photoId":"placeholder:[a-z0-9-]+"/);
    }
  });
});
