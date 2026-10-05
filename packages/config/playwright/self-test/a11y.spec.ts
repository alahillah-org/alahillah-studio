// Proves the shared accessibility checks catch what they claim to (P1-03 criterion 4), in all
// four projects (LTR and RTL, 360 and 1280 px).
import { directionOf } from "@alahillah/i18n";
import type { Page } from "@playwright/test";
import { expect, expectAccessible, expectVisibleFocus, test } from "../index.ts";

function render(page: Page, locale: "en" | "ar", body: string) {
  return page.setContent(
    `<!doctype html><html lang="${locale}" dir="${directionOf(locale)}"><head>` +
      `<meta name="viewport" content="width=device-width, initial-scale=1"><title>Test</title>` +
      `<style>body { margin: 0; font: 16px sans-serif } .ring:focus-visible { outline: none; box-shadow: 0 0 0 3px oklch(0.2 0 0 / 0.5) }</style>` +
      `</head><body><main><h1>Page</h1>${body}</main></body></html>`,
  );
}

test("a labelled form passes the axe scan", async ({ page, siteLocale }) => {
  await render(page, siteLocale, `<label for="name">Name</label><input id="name">`);
  await expectAccessible(page);
});

test("an unlabelled input fails the axe scan", async ({ page, siteLocale }) => {
  await render(page, siteLocale, `<input>`);
  await expect(expectAccessible(page)).rejects.toThrow(/axe violations/);
});

test("low contrast fails the axe scan in English", async ({ page, siteLocale }) => {
  test.skip(siteLocale === "ar", "axe skips colour contrast of Arabic text (research note)");
  await render(page, siteLocale, `<p style="color: #c8c8c8">Hard to read</p>`);
  await expect(expectAccessible(page)).rejects.toThrow(/axe violations/);
});

test("the browser's default focus outline counts as visible", async ({ page, siteLocale }) => {
  await render(page, siteLocale, `<button>Go</button>`);
  await page.keyboard.press("Tab");
  await expectVisibleFocus(page.getByRole("button"));
});

test("a Tailwind-style focus ring counts as visible", async ({ page, siteLocale }) => {
  await render(page, siteLocale, `<button class="ring">Go</button>`);
  await page.keyboard.press("Tab");
  await expectVisibleFocus(page.getByRole("button"));
});

test("a control without any focus indicator fails", async ({ page, siteLocale }) => {
  await render(page, siteLocale, `<button style="outline: none">Go</button>`);
  await page.keyboard.press("Tab");
  await expect(expectVisibleFocus(page.getByRole("button"))).rejects.toThrow(/outline or a ring/);
});
