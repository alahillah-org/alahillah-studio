// Staff manage any company's catalog from the studio (P1-08 acceptance criterion 1): a site made
// from the template, then its catalog through the shared editors with the staff (aal2) session.
// English projects only (the studio interface is English, plan §15.4); the owner side, in English
// and Arabic, is apps/portal/e2e/catalog.spec.ts.
import { expect, expectAccessible, test } from "@alahillah/config/playwright";
import { admin, createUser } from "../test/staff";
import { companies, createSite, signIn, unique } from "./support";

test.skip(!process.env["E2E_SUPABASE"], "needs the local Supabase stack (pnpm db:start)");

test("staff open a site's catalog from the library and add a service", async ({
  page,
  checkPage,
}) => {
  const user = await createUser("staff", true);
  await signIn(page, user);
  const slug = unique();
  await createSite(page, slug);
  await expect(page).toHaveURL(`/sites/${slug}/settings?created=1`);

  await page.goto("/");
  await page
    .locator(`[data-design="sites/${slug}"]`)
    .getByRole("link", { name: "Catalog" })
    .click();
  await expect(page).toHaveURL(`/sites/${slug}/catalog`);
  await expect(page.getByRole("heading", { name: "Services", level: 2 })).toBeVisible();
  // The template's sample services came with the site.
  await expect(page.locator("[data-service]")).toHaveCount(2);
  await checkPage();
  await expectAccessible(page);

  await page.getByRole("button", { name: "Add service" }).click();
  await page.getByLabel("Name (English)", { exact: true }).fill("Sofa cleaning");
  await page.getByLabel("Name (Arabic)", { exact: true }).fill("تنظيف الكنب");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const row = page.locator('[data-service="Sofa cleaning"]');
  await expect(row).toContainText("تنظيف الكنب");
  await expect(row.getByTestId("missing-arabic")).toHaveCount(0);

  const [company] = await companies(slug);
  const stored = (await admin(
    `/rest/v1/services?company_id=eq.${company?.id}&select=name,sort&order=sort`,
  )) as { name: { en: string; ar: string }; sort: number }[];
  expect(stored.at(-1)).toEqual({ name: { en: "Sofa cleaning", ar: "تنظيف الكنب" }, sort: 3 });
  await checkPage();
});
