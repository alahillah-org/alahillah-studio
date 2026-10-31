import { expect, expectAccessible, test } from "@alahillah/config/playwright";

const HEADING = {
  en: "Run your shop's orders in one place",
  ar: "نظّم طلبات محلك في مكان واحد",
} as const;
const HOME = { en: "/en/", ar: "/" } as const;
const TITLE = { en: "Khidmah Partners", ar: "شركاء خدمة" } as const;

test("the placeholder shows in the project's language and direction", async ({
  page,
  siteLocale,
  checkPage,
}) => {
  await page.goto(HOME[siteLocale]);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(HEADING[siteLocale]);
  await expect(page).toHaveTitle(TITLE[siteLocale]);
  await checkPage();
  // axe's colour-contrast rule silently skips most Arabic text, so Arabic projects disable it and
  // contrast is covered by the English projects (packages/config/playwright/a11y.ts).
  await expectAccessible(page, siteLocale === "ar" ? { disableRules: ["color-contrast"] } : {});
});

test("the language link opens the other language", async ({ page, siteLocale }) => {
  const other = siteLocale === "ar" ? "en" : "ar";
  await page.goto(HOME[siteLocale]);
  const link = page.getByRole("link", { name: other === "en" ? "English" : "العربية" });
  await expect(link).toHaveAttribute("hreflang", other);
  await expect(link).toHaveAttribute("lang", other);
  await link.click();
  await expect.poll(() => new URL(page.url()).pathname).toBe(HOME[other]);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(HEADING[other]);
  await expect(page.locator("html")).toHaveAttribute("lang", other);
  await expect(page.locator("html")).toHaveAttribute("dir", other === "ar" ? "rtl" : "ltr");
  await expect(page).toHaveTitle(TITLE[other]);
});

test("Arabic is the default for a path without a language", async ({ page }) => {
  await page.goto("/orders");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(HEADING.ar);
});
