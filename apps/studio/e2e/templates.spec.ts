// The template library (P1-15): "Use template" on each of Base, Services and Cleaning creates a
// valid site with the template's pages and sample catalog, and the editor opens it with nothing
// for the Checks panel to report. English projects only (the studio interface is English).
import { loadSite } from "@alahillah/engine/node";
import { sectionRegistry } from "@alahillah/sections";
import { expect, test } from "@alahillah/config/playwright";
import { readFileSync } from "node:fs";
import path from "node:path";
import { admin, createUser } from "../test/staff";
import { companies, signIn, unique } from "./support";

test.skip(!process.env["E2E_SUPABASE"], "needs the local Supabase stack (pnpm db:start)");

const root = () => process.env["E2E_STUDIO_ROOT"] ?? "";
const FRAME = "#preview-frame"; // Puck's canvas iframe (0.23)

const TEMPLATES = [
  { name: "base", websiteType: "Business Display" },
  { name: "services", websiteType: "Services" },
  { name: "cleaning", websiteType: "Services" },
] as const;

for (const { name, websiteType } of TEMPLATES) {
  test(
    `use template "${name}" creates a site that renders with no checks (P1-15 criterion 1)`,
    { tag: "@desktop-only" },
    async ({ page }) => {
      await signIn(page, await createUser("staff", true));
      const slug = unique();
      await page.goto(`/new?template=${name}`);
      await expect(page.getByLabel("Template")).toHaveValue(name);
      await page.getByLabel("Company name (English)").fill("Palm Services");
      await page.getByLabel("Company name (Arabic)").fill("بالم للخدمات");
      await page.getByLabel("Site address name (slug)").fill(slug);
      await page.getByLabel("Website type").selectOption({ label: websiteType });
      await page.getByLabel("WhatsApp").fill("+971 50 123 4567");
      await page.getByRole("button", { name: "Create site" }).click();
      await expect(page).toHaveURL(`/sites/${slug}/settings?created=1`);

      // The site has the template's pages and loads with the real section registry.
      const { site, pages } = loadSite(path.join(root(), "sites", slug), { sectionRegistry });
      const template = JSON.parse(
        readFileSync(path.join(root(), "templates", name, "site.json"), "utf8"),
      ) as { pages: string[] };
      expect(site).toMatchObject({ slug, status: "draft", provenance: { template: name } });
      expect(pages.map((p) => p.id)).toEqual(template.pages);

      // Its company got the template's sample catalog.
      const seed = JSON.parse(
        readFileSync(path.join(root(), "templates", name, "catalog-seed.json"), "utf8"),
      ) as { services: unknown[]; categories: unknown[] };
      const [company] = await companies(slug);
      expect(company?.id).toBe(site.companyId);
      const services = (await admin(
        `/rest/v1/services?company_id=eq.${company?.id}&select=id`,
      )) as unknown[];
      const categories = (await admin(
        `/rest/v1/service_categories?company_id=eq.${company?.id}&select=id`,
      )) as unknown[];
      expect([services.length, categories.length]).toEqual([
        seed.services.length,
        seed.categories.length,
      ]);

      // Every page opens in the editor, and the Checks panel has nothing to report.
      for (const id of template.pages) {
        await page.goto(`/sites/${slug}/pages/${id}/edit`);
        await expect(page.frameLocator(FRAME).locator("footer").first()).toBeVisible();
      }
      await page.getByRole("button", { name: /^Checks/ }).click();
      await expect(page.getByText("Nothing to fix.")).toBeVisible();
    },
  );
}
