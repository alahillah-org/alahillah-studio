import { createSectionRegistry, loadTemplate, type CatalogSeed } from "@alahillah/engine/node";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { StepError } from "./steps.ts";
import { createSiteFromTemplate, type CompanyStore, type SiteFolders } from "./use-template.ts";

const registry = createSectionRegistry([], { allowUnknown: true });
const FIXTURE = path.join(
  import.meta.dirname,
  "..",
  "..",
  "test",
  "fixtures",
  "templates",
  "starter",
);

/** In-memory Supabase and repository, recording what exists. One method can be made to fail. */
function fakes(failAt?: string) {
  const state = {
    companies: new Set<string>(),
    sites: new Set<string>(),
    catalog: new Map<string, CatalogSeed>(),
    folders: new Map<string, unknown>(),
  };
  const maybeFail = (name: string) => {
    if (name === failAt) throw new Error(`${name} failed`);
  };
  const store: CompanyStore = {
    createCompany: async (company) => {
      maybeFail("createCompany");
      state.companies.add(company.slug);
      return company.slug;
    },
    deleteCompany: async (id) => void state.companies.delete(id),
    createSite: async (companyId, slug) => {
      maybeFail("createSite");
      state.sites.add(slug);
      return `site-${companyId}`;
    },
    deleteSite: async (id) => void state.sites.delete(id.replace(/^site-/, "")),
    seedCatalog: async (companyId, seed) => {
      maybeFail("seedCatalog");
      state.catalog.set(companyId, seed);
      // Like the real store: categories are written, then the services insert fails.
      maybeFail("seedCatalogPartly");
    },
    deleteCatalog: async (companyId) => void state.catalog.delete(companyId),
  };
  const folders: SiteFolders = {
    createSite: async (slug, doc) => {
      maybeFail("createFolder");
      state.folders.set(slug, doc);
    },
    removeSite: async (slug) => void state.folders.delete(slug),
  };
  return { state, store, folders };
}

const loaded = loadTemplate(FIXTURE, { sectionRegistry: registry });
const input = {
  slug: "bright-clean",
  name: { en: "Bright Clean", ar: "برايت كلين" },
  defaultLocale: "en" as const,
  phone: "+971 4 123 4567",
  modules: { display: { enabled: true }, services: { enabled: true } },
  template: {
    name: "starter",
    file: loaded.template,
    pages: loaded.pages,
    seed: loaded.catalogSeed,
  },
  commit: "3aadd82",
};

describe("createSiteFromTemplate (acceptance criterion 2)", () => {
  it("creates the company, site, catalog and folder", async () => {
    const { state, store, folders } = fakes();
    await createSiteFromTemplate(input, { store, folders, registry });
    expect([...state.companies]).toEqual(["bright-clean"]);
    expect([...state.sites]).toEqual(["bright-clean"]);
    expect(state.catalog.get("bright-clean")?.services.length).toBeGreaterThan(0);
    expect(state.folders.get("bright-clean")).toMatchObject({
      site: {
        slug: "bright-clean",
        companyId: "bright-clean",
        provenance: { template: "starter", commit: "3aadd82" },
      },
    });
  });

  it.each(["createCompany", "createSite", "seedCatalog", "seedCatalogPartly", "createFolder"])(
    "leaves no partial state when %s fails",
    async (failAt) => {
      const { state, store, folders } = fakes(failAt);
      await expect(
        createSiteFromTemplate(input, { store, folders, registry }),
      ).rejects.toBeInstanceOf(StepError);
      expect(
        state.companies.size + state.sites.size + state.catalog.size + state.folders.size,
      ).toBe(0);
    },
  );
});
