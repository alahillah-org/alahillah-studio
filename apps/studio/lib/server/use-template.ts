// "Use template" (plan §14.1, P1-07): company and site rows, the template's catalog, then the site
// folder, each undone if a later step fails (no partial state). The database and the file system
// are passed in, so the steps and their compensation are unit-tested with fakes.
import {
  siteFromTemplate,
  type CatalogSeed,
  type NewSiteInput,
  type PageFile,
  type SectionRegistry,
  type TemplateFile,
} from "@alahillah/engine";
import type { Locale } from "@alahillah/i18n";
import { runSteps } from "./steps.ts";

export type NewCompany = { slug: string; name: { en: string; ar: string }; defaultLocale: Locale };

/** What "Use template" writes to Supabase (as the signed-in staff member). */
export interface CompanyStore {
  createCompany(company: NewCompany): Promise<string>;
  deleteCompany(companyId: string): Promise<void>;
  createSite(companyId: string, slug: string): Promise<string>;
  deleteSite(siteId: string): Promise<void>;
  seedCatalog(companyId: string, seed: CatalogSeed): Promise<void>;
  deleteCatalog(companyId: string): Promise<void>;
}

/** What it writes to the repository. */
export interface SiteFolders {
  createSite(slug: string, doc: { site: NewSiteDoc["site"]; pages: PageFile[] }): Promise<void>;
  removeSite(slug: string): Promise<void>;
}

type NewSiteDoc = ReturnType<typeof siteFromTemplate>;

export type UseTemplateInput = Omit<NewSiteInput, "companyId" | "provenance"> & {
  template: {
    name: string;
    file: TemplateFile;
    pages: readonly PageFile[];
    seed: CatalogSeed | null;
  };
  commit: string | null;
};

export async function createSiteFromTemplate(
  input: UseTemplateInput,
  deps: { store: CompanyStore; folders: SiteFolders; registry: SectionRegistry },
): Promise<{ companyId: string; siteId: string }> {
  const { store, folders } = deps;
  let companyId = "";
  let siteId = "";
  await runSteps([
    {
      name: "Creating the company",
      run: async () => {
        companyId = await store.createCompany({
          slug: input.slug,
          name: { en: input.name.en ?? "", ar: input.name.ar ?? "" },
          defaultLocale: input.defaultLocale,
        });
      },
      undo: () => store.deleteCompany(companyId),
    },
    {
      name: "Creating the site",
      run: async () => {
        siteId = await store.createSite(companyId, input.slug);
      },
      undo: () => store.deleteSite(siteId),
    },
    {
      name: "Copying the template's catalog",
      run: async () => {
        if (input.template.seed) await store.seedCatalog(companyId, input.template.seed);
      },
      undo: () => store.deleteCatalog(companyId),
      // Categories are inserted before the services: a failed services insert leaves them behind,
      // and they would block deleting the company (code review P1-07).
      undoIfFailed: true,
    },
    {
      // Last: the folder is the one thing a developer sees and commits, so it only appears when
      // everything else worked.
      name: "Writing the site's design files",
      run: async () => {
        const doc = siteFromTemplate(
          { template: input.template.file, pages: input.template.pages },
          {
            ...input,
            companyId,
            provenance: { template: input.template.name, commit: input.commit },
          },
          deps.registry,
        );
        await folders.createSite(input.slug, doc);
      },
      undo: () => folders.removeSite(input.slug),
    },
  ]);
  return { companyId, siteId };
}
