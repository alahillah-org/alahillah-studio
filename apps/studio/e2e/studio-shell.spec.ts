// The studio shell (P1-07) against the local Supabase stack: staff sign-in with TOTP, the gate,
// "Use template" (with a real mid-way failure), site settings and "Save as template". English
// projects only (the studio interface is English, plan §15.4). Every test signs in a fresh staff
// user; designs are written to a scratch root (E2E_STUDIO_ROOT), never the repository.
import { loadSite } from "@alahillah/engine/node";
import { sectionRegistry } from "@alahillah/sections";
import { expect, test } from "@alahillah/config/playwright";
import type { Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { freshWindow, totp } from "../../../scripts/totp.mjs";
import { admin, createUser, type TestUser } from "../test/staff";

test.skip(!process.env["E2E_SUPABASE"], "needs the local Supabase stack (pnpm db:start)");

const root = () => process.env["E2E_STUDIO_ROOT"] ?? "";

/** The studio's own alerts (Next's route announcer is a role="alert" too). */
const alert = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });
const unique = () => `e2e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

async function signInWithPassword(page: Page, user: TestUser) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Continue" }).click();
}

/** Password, then TOTP enrolment (first sign-in): the session is aal2. */
async function signIn(page: Page, user: TestUser) {
  await signInWithPassword(page, user);
  const secret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
  await expect(page.getByLabel("6-digit code")).toHaveValue("");
  await freshWindow();
  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1, name: "Library" })).toBeVisible();
}

async function companies(slug: string) {
  return (await admin(`/rest/v1/companies?slug=eq.${slug}&select=id`)) as { id: string }[];
}

/** SQL on the local stack's database container (publishing a release is P1-11's). */
function sql(statement: string) {
  execFileSync(
    "docker",
    [
      "exec",
      "supabase_db_alahillah-studio",
      "psql",
      "-U",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      statement,
    ],
    {
      stdio: "pipe",
    },
  );
}

async function createSite(page: Page, slug: string) {
  await page.goto("/new?template=starter");
  // The template list loads from the server first.
  await expect(page.getByLabel("Template")).toHaveValue("starter");
  await page.getByLabel("Company name (English)").fill("Bright Clean");
  await page.getByLabel("Company name (Arabic)").fill("برايت كلين");
  await page.getByLabel("Site address name (slug)").fill(slug);
  await page.getByLabel("Phone").fill("+971 4 123 4567");
  await page.getByRole("button", { name: "Create site" }).click();
}

test("signed out, every studio screen sends you to sign-in", async ({ page }) => {
  for (const route of ["/", "/new", "/sites/any/settings", "/sites/any/save-as-template"]) {
    await page.goto(route);
    await expect(page).toHaveURL(
      new RegExp(`/sign-in\\?next=${encodeURIComponent(route).replace(/[/]/g, "%2F")}`),
    );
    await expect(page.getByRole("heading", { name: "Sign in to the studio" })).toBeVisible();
  }
});

test("a password alone (no two-factor) never opens the studio", async ({ page, checkPage }) => {
  const user = await createUser("aal1", true);
  await signInWithPassword(page, user);
  await expect(page.getByTestId("totp-secret")).toBeVisible();
  await checkPage();
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in/);
});

test("staff sign in with TOTP and see the library; sign-out ends it", async ({
  page,
  checkPage,
}) => {
  const user = await createUser("staff", true);
  await signIn(page, user);
  await expect(page.locator('[data-design="templates/starter"]')).toBeVisible();
  await checkPage();
  await page.goto("/new");
  await expect(page.getByLabel("Template")).toBeVisible();
  await checkPage();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in/);
});

test("use template creates a valid site, company and catalog (acceptance criterion 2)", async ({
  page,
}) => {
  const user = await createUser("staff", true);
  await signIn(page, user);
  const slug = unique();
  await createSite(page, slug);
  await expect(page).toHaveURL(`/sites/${slug}/settings?created=1`);

  // The folder loads with the real section registry (what `pnpm designs:validate` checks).
  const dir = path.join(root(), "sites", slug);
  const { site } = loadSite(dir, { sectionRegistry });
  expect(site).toMatchObject({ slug, status: "draft", provenance: { template: "starter" } });
  const [company] = await companies(slug);
  expect(company?.id).toBe(site.companyId);
  const services = (await admin(
    `/rest/v1/services?company_id=eq.${company?.id}&select=id`,
  )) as unknown[];
  const sites = (await admin(`/rest/v1/sites?slug=eq.${slug}&select=id`)) as unknown[];
  expect([services.length, sites.length]).toEqual([2, 1]);
});

test("a failure mid-way leaves no partial state (acceptance criterion 2)", async ({ page }) => {
  const user = await createUser("staff", true);
  await signIn(page, user);
  const slug = unique();
  // The last step (the site folder) fails: something is already there.
  mkdirSync(path.join(root(), "sites", slug));
  await createSite(page, slug);
  await expect(alert(page, "Writing the site's design files failed")).toBeVisible();
  await expect(page).toHaveURL(/\/new/);
  expect(await companies(slug)).toEqual([]);
  expect(await admin(`/rest/v1/sites?slug=eq.${slug}&select=id`)).toEqual([]);
});

test("settings block invalid modules and save valid changes (acceptance criterion 4)", async ({
  page,
  checkPage,
}) => {
  const user = await createUser("staff", true);
  await signIn(page, user);
  const slug = unique();
  await createSite(page, slug);
  await expect(page).toHaveURL(`/sites/${slug}/settings?created=1`);

  await expect(page.getByLabel("Preset")).toBeVisible();
  await checkPage();
  await page.getByRole("checkbox", { name: "Services" }).uncheck();
  await expect(page.getByTestId("module-issues")).toHaveText('module "quotes" requires "services"');
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(
    alert(page, 'site.json: modules: module "quotes" requires "services"'),
  ).toBeVisible();

  await page.getByRole("checkbox", { name: "Services" }).check();
  await page.getByLabel("Preset").selectOption("forest");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("status").last()).toHaveText(
    "Saved. Commit the changes when you are ready.",
  );
  const file = JSON.parse(readFileSync(path.join(root(), "sites", slug, "site.json"), "utf8")) as {
    theme: { preset: string };
  };
  expect(file.theme.preset).toBe("forest");
});

test("save as template: only from a live site, and without customer data (acceptance criterion 3)", async ({
  page,
  checkPage,
}) => {
  const user = await createUser("staff", true);
  await signIn(page, user);
  const slug = unique();
  await createSite(page, slug);
  await expect(page).toHaveURL(`/sites/${slug}/settings?created=1`);

  const fill = async (name: string) => {
    await page.goto(`/sites/${slug}/save-as-template`);
    await page.getByLabel("Template name").fill(name);
    await page.getByLabel("Category").fill("cleaning");
    await page.getByLabel("Title (English)").fill("Cleaning");
    await page.getByLabel("Title (Arabic)").fill("التنظيف");
    await page.getByLabel("Description (English)").fill("For cleaning companies");
    await page.getByLabel("Description (Arabic)").fill("لشركات التنظيف");
    await page.getByRole("button", { name: "Preview the template" }).click();
  };
  const name = unique();

  // A draft site has no production release yet.
  await fill(name);
  await expect(alert(page, "Only a site with a published production release")).toBeVisible();

  sql(`insert into private.site_releases (id, site_id, kind, commit_sha, catalog_version, run_id)
       select '${slug}-r1', id, 'production', repeat('a', 40), catalog_version, 1 from public.sites where slug = '${slug}';
       update public.sites set mode = 'production', live_release_id = '${slug}-r1' where slug = '${slug}';`);
  await fill(name);
  await expect(page.getByRole("heading", { name: "What will be written" })).toBeVisible();
  await expect(page.getByTestId("customer-data")).toHaveCount(0);
  await checkPage();
  await page.getByRole("button", { name: "Save template" }).click();
  await expect(page).toHaveURL(`/?saved=${name}`);

  const dir = path.join(root(), "templates", name);
  const written = ["site.json", "catalog-seed.json", "pages/home.json", "pages/contact.json"]
    .map((file) => readFileSync(path.join(dir, file), "utf8"))
    .join("\n");
  const [company] = await companies(slug);
  expect(written).not.toContain(company?.id ?? "never");
  expect(written).not.toMatch(
    /[\w.+-]+@[\w-]+\.[\w.]+|\+971|Bright Clean|برايت كلين|"companyId"|"domains"/,
  );
  expect(existsSync(path.join(root(), "templates", name, "site.json"))).toBe(true);
});
