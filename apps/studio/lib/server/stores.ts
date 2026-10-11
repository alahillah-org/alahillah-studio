// The real CompanyStore and SiteFolders for "Use template": Supabase as the signed-in staff member
// (RLS decides; no secret key) and the repository through the engine writer.
import type { DataClient } from "@alahillah/data";
import { writeSite, type CatalogSeed, type SectionRegistry } from "@alahillah/engine/node";
import { createDesignFolder, removeDesignFolder } from "./paths.ts";
import type { CompanyStore, SiteFolders } from "./use-template.ts";

function fail(what: string, error: { message: string } | null): never {
  throw new Error(`${what}: ${error?.message ?? "no row returned"}`);
}

export function supabaseStore(client: DataClient): CompanyStore {
  return {
    async createCompany(company) {
      const { data, error } = await client
        .from("companies")
        .insert({ slug: company.slug, name: company.name, default_locale: company.defaultLocale })
        .select("id")
        .single();
      return data?.id ?? fail("Creating the company", error);
    },
    async deleteCompany(companyId) {
      // RLS turns a refused delete into "0 rows": check the row really went (security review L4).
      const { data, error } = await client
        .from("companies")
        .delete()
        .eq("id", companyId)
        .select("id");
      if (error || !data?.length) {
        throw new Error(`Removing the company: ${error?.message ?? "nothing was deleted"}`);
      }
    },
    async createSite(companyId, slug) {
      const { data, error } = await client
        .from("sites")
        .insert({ company_id: companyId, slug })
        .select("id")
        .single();
      return data?.id ?? fail("Creating the site", error);
    },
    async deleteSite(siteId) {
      const { data, error } = await client.from("sites").delete().eq("id", siteId).select("id");
      if (error || !data?.length) {
        throw new Error(`Removing the site: ${error?.message ?? "nothing was deleted"}`);
      }
    },
    async seedCatalog(companyId, seed: CatalogSeed) {
      const categoryIds = new Map<string, string>();
      for (const [index, category] of seed.categories.entries()) {
        const { data, error } = await client
          .from("service_categories")
          .insert({ company_id: companyId, name: category.name, sort: index + 1 })
          .select("id")
          .single();
        categoryIds.set(category.id, data?.id ?? fail("Copying the template's categories", error));
      }
      if (seed.services.length === 0) return;
      const { error } = await client.from("services").insert(
        seed.services.map((service) => ({
          company_id: companyId,
          name: service.name,
          sort: service.sort,
          featured: service.featured,
          ...(service.description ? { short_desc: service.description } : {}),
          ...(service.priceLabel ? { price_label: service.priceLabel } : {}),
          ...(service.category ? { category_id: categoryIds.get(service.category) ?? null } : {}),
        })),
      );
      if (error) throw new Error(`Copying the template's services: ${error.message}`);
    },
    async deleteCatalog(companyId) {
      const services = await client.from("services").delete().eq("company_id", companyId);
      if (services.error) throw new Error(`Removing the services: ${services.error.message}`);
      const categories = await client
        .from("service_categories")
        .delete()
        .eq("company_id", companyId);
      if (categories.error) throw new Error(`Removing the categories: ${categories.error.message}`);
    },
  };
}

export function siteFolders(root: string, sectionRegistry: SectionRegistry): SiteFolders {
  return {
    async createSite(slug, doc) {
      await createDesignFolder(root, "sites", slug, async (temp) => {
        await writeSite(temp, doc, { sectionRegistry });
      });
    },
    async removeSite(slug) {
      removeDesignFolder(root, "sites", slug);
    },
  };
}
