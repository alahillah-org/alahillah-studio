// The catalog editors as an owner sees them (P1-08 acceptance criteria 1–4), through the portal
// harness against the local Supabase stack, in English and Arabic at 360 and 1280 px. Every test
// makes its own company and owner; the owner's session is the only thing the browser gets.
import { expect, expectAccessible, test } from "@alahillah/config/playwright";
import arCatalog from "@alahillah/i18n/messages/ar/catalog.json" with { type: "json" };
import enCatalog from "@alahillah/i18n/messages/en/catalog.json" with { type: "json" };
import type { Page } from "@playwright/test";
import {
  admin,
  createCompany,
  ownerSession,
  storedCategories,
  storedPhotos,
  storedServices,
  type OwnerSession,
} from "./owner";

test.skip(!process.env["E2E_SUPABASE"], "needs the local Supabase stack (pnpm db:start)");

const MESSAGES = { en: enCatalog, ar: arCatalog };

/** An ICU message with simple `{name}` arguments filled in and rich-text tags dropped. */
const fill = (message: string, values: Record<string, string | number>) =>
  message.replace(/<\/?\w+>/g, "").replace(/\{(\w+)\}/g, (_, key: string) => String(values[key]));

// A 1×1 PNG: decodable, so the editors resize and convert it.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

async function openCatalog(page: Page, session: OwnerSession, locale: string, company?: string) {
  await page.addInitScript((value) => {
    sessionStorage.setItem("portal-harness:session", value);
  }, JSON.stringify(session));
  const query = new URLSearchParams({ locale, ...(company ? { company } : {}) });
  await page.goto(`/harness.html?${query.toString()}`);
}

const AR_NAMES: Record<string, string> = {
  Carpets: "سجاد",
  Windows: "نوافذ",
  Sofas: "كنب",
  "Private service": "خدمة خاصة",
};

async function seedServices(companyId: string, names: string[]) {
  await admin("/rest/v1/services", {
    method: "POST",
    body: names.map((en, index) => ({
      company_id: companyId,
      name: { en, ar: AR_NAMES[en] ?? en },
      sort: index + 1,
    })),
  });
}

test("an owner adds a service; Arabic shows the EN reference and the missing-Arabic warning", async ({
  page,
  siteLocale,
  checkPage,
}) => {
  const m = MESSAGES[siteLocale];
  const company = await createCompany("crud");
  await openCatalog(page, await ownerSession(company), siteLocale);
  await expect(page.getByText(m.emptyServices)).toBeVisible();

  await page.getByRole("button", { name: m.addService }).click();
  const english = page.getByLabel(`${m.fields.name} (${m.english})`, { exact: true });
  await english.fill("Window cleaning");
  // The Arabic name field carries the English text as a reference line (criterion 3).
  const nameField = page.getByLabel(`${m.fields.name} (${m.arabic})`, { exact: true });
  await expect(nameField).toHaveAccessibleDescription(
    fill(m.enReference, { text: "Window cleaning" }),
  );
  await checkPage();
  await expectAccessible(page);
  await page.getByRole("button", { name: m.save, exact: true }).click();

  const row = page.locator('[data-service="Window cleaning"]');
  await expect(row.getByTestId("missing-arabic")).toHaveText(m.missingArabic);
  await checkPage();

  // Edit: add the Arabic name and the warning goes.
  await row.getByRole("button", { name: fill(m.editItem, { name: "Window cleaning" }) }).click();
  await nameField.fill("تنظيف النوافذ");
  await page.getByRole("button", { name: m.save, exact: true }).click();
  await expect(row.getByTestId("missing-arabic")).toHaveCount(0);
  await expect(row).toContainText("تنظيف النوافذ");
  expect(await storedServices(company)).toEqual([
    { name: { en: "Window cleaning", ar: "تنظيف النوافذ" }, sort: 1, deleted_at: null },
  ]);

  // Survives a reload: it was saved, not just shown.
  await page.reload();
  await expect(page.locator('[data-service="Window cleaning"]')).toContainText("تنظيف النوافذ");
});

test("reorder works with the keyboard; remove and undo restore the service", async ({
  page,
  siteLocale,
}) => {
  const m = MESSAGES[siteLocale];
  // Button names use the interface language's name of the item.
  const name = (en: string) => (siteLocale === "ar" ? (AR_NAMES[en] ?? en) : en);
  const company = await createCompany("order");
  await seedServices(company, ["Carpets", "Windows", "Sofas"]);
  await openCatalog(page, await ownerSession(company), siteLocale);

  const down = page.getByRole("button", {
    name: fill(m.moveDown, { name: name("Carpets"), position: 1, total: 3 }),
  });
  await down.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: name("Carpets") })).toHaveText(
    fill(m.moved, { name: name("Carpets"), position: 2, total: 3 }),
  );
  await expect
    .poll(() =>
      page
        .locator("[data-service]")
        .evaluateAll((rows) => rows.map((row) => row.dataset["service"])),
    )
    .toEqual(["Windows", "Carpets", "Sofas"]);
  await expect(
    page.getByRole("button", {
      name: fill(m.moveDown, { name: name("Carpets"), position: 2, total: 3 }),
    }),
  ).toBeFocused();
  await expect
    .poll(async () => (await storedServices(company)).map((row) => row.name.en))
    .toEqual(["Windows", "Carpets", "Sofas"]);

  await page.getByRole("button", { name: fill(m.removeItem, { name: name("Sofas") }) }).click();
  await expect(page.locator('[data-service="Sofas"]')).toHaveCount(0);
  await expect
    .poll(async () => (await storedServices(company)).find((row) => row.name.en === "Sofas"))
    .toMatchObject({ deleted_at: expect.any(String) });
  await page.getByRole("button", { name: m.undo }).click();
  await expect(page.locator('[data-service="Sofas"]')).toBeVisible();
  await expect
    .poll(async () => (await storedServices(company)).every((row) => row.deleted_at === null))
    .toBe(true);
});

test("uploads refuse wrong types and oversized files; a photo lands in the company folder", async ({
  page,
  siteLocale,
  checkPage,
}) => {
  const m = MESSAGES[siteLocale];
  const company = await createCompany("photo");
  await openCatalog(page, await ownerSession(company), siteLocale);
  await page.getByRole("button", { name: m.addService }).click();
  const file = page.locator('input[type="file"]');

  // A GIF named .jpg: refused by its bytes, not its name (criterion 2).
  await file.setInputFiles({
    name: "photo.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("GIF89a\x01\x00\x01\x00\x00\x00\x00;", "latin1"),
  });
  await expect(page.getByText(m.photo.wrongType)).toBeVisible();
  await file.setInputFiles({
    name: "huge.png",
    mimeType: "image/png",
    buffer: Buffer.concat([PNG, Buffer.alloc(10 * 1024 * 1024)]),
  });
  await expect(page.getByText(m.photo.tooLarge)).toBeVisible();
  expect(await storedPhotos(company)).toEqual([]);

  await file.setInputFiles({ name: "shop.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("button", { name: m.photo.change })).toBeVisible();
  const [photo] = await storedPhotos(company);
  expect(photo?.storage_path).toMatch(new RegExp(`^companies/${company}/[0-9a-f-]{36}\\.webp$`));
  expect(photo).toMatchObject({ width: 1, height: 1 });
  await checkPage();

  // The focal point moves with the arrow keys, over the image's own pixels in both directions.
  await page.getByRole("button", { name: fill(m.photo.focalSet, { x: 50, y: 50 }) }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("focal-text")).toHaveText(fill(m.photo.focalSet, { x: 55, y: 50 }));
  // The description is saved with the service, by the form's one Save button.
  await page.getByLabel(`${m.fields.name} (${m.english})`, { exact: true }).fill("Shop front");
  await page
    .getByLabel(`${m.photo.alt} (${m.english})`, { exact: true })
    .fill("The shop from outside");
  await page.getByLabel(`${m.photo.alt} (${m.arabic})`, { exact: true }).fill("المحل من الخارج");
  await page.getByRole("button", { name: m.save, exact: true }).click();
  await expect(page.locator('[data-service="Shop front"] img')).toBeVisible();
  expect((await storedPhotos(company))[0]).toMatchObject({
    alt: { en: "The shop from outside", ar: "المحل من الخارج" },
    focal_x: 0.55,
    focal_y: 0.5,
  });
});

test("an owner's attempt on another company's catalog fails at RLS and says so", async ({
  page,
  siteLocale,
}) => {
  const m = MESSAGES[siteLocale];
  const own = await createCompany("own");
  const other = await createCompany("other");
  await seedServices(other, ["Private service"]);
  await openCatalog(page, await ownerSession(own), siteLocale, other);

  // RLS hides the other company's rows...
  await expect(page.getByText(m.emptyServices)).toBeVisible();
  await expect(page.locator('[data-service="Private service"]')).toHaveCount(0);
  // ...and refuses writes, which the editors report (criterion 1).
  await page.getByRole("button", { name: m.addService }).click();
  await page.getByLabel(`${m.fields.name} (${m.english})`, { exact: true }).fill("Intruder");
  await page.getByRole("button", { name: m.save, exact: true }).click();
  await expect(page.getByText(fill(m.saveFailed, { reason: m.notAllowed }))).toBeVisible();
  await expect(page.locator('[data-service="Intruder"]')).toHaveCount(0);
  expect((await storedServices(other)).map((row) => row.name.en)).toEqual(["Private service"]);
});

test("the forms explain refused values in the interface language", async ({ page, siteLocale }) => {
  const m = MESSAGES[siteLocale];
  const company = await createCompany("problems");
  await openCatalog(page, await ownerSession(company), siteLocale);
  await page.getByRole("button", { name: m.addService }).click();
  await page.getByRole("button", { name: m.save, exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText(
    fill(m.problems.required, { field: m.fields.name }),
  );
  expect(await storedServices(company)).toEqual([]);
});

test("categories: an Arabic-only name, remove, and restore from Recently removed", async ({
  page,
  siteLocale,
  checkPage,
}) => {
  const m = MESSAGES[siteLocale];
  const company = await createCompany("categories");
  await openCatalog(page, await ownerSession(company), siteLocale);
  await page.getByRole("tab", { name: m.categories }).click();
  await page.getByRole("button", { name: m.addCategory }).click();
  await page.getByLabel(`${m.fields.name} (${m.arabic})`, { exact: true }).fill("سجاد");
  await page.getByRole("button", { name: m.save, exact: true }).click();
  const row = page.locator('[data-category="سجاد"]');
  await expect(row.getByTestId("missing-arabic")).toHaveCount(0);
  expect(await storedCategories(company)).toEqual([{ name: { ar: "سجاد" }, deleted_at: null }]);
  await checkPage();

  await row.getByRole("button", { name: fill(m.removeItem, { name: "سجاد" }) }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole("tab", { name: m.recentlyRemoved }).click();
  await page.getByRole("button", { name: fill(m.restoreItem, { name: "سجاد" }) }).click();
  await page.getByRole("tab", { name: m.categories }).click();
  await expect(page.locator('[data-category="سجاد"]')).toBeVisible();
  await expect.poll(async () => (await storedCategories(company))[0]?.deleted_at).toBeNull();
  await checkPage();
});
