// Proves the shared checks catch what they claim to (P1-01 acceptance criterion 2). Runs in all
// four projects, so every case is checked in LTR and RTL at 360 and 1280 px.
import { directionOf, type Locale } from "@alahillah/i18n";
import type { Page } from "@playwright/test";
import { expect, findHorizontalOverflow, test } from "../index.ts";

function render(page: Page, locale: Locale, body: string, dir: string = directionOf(locale)) {
  return page.setContent(
    `<!doctype html><html lang="${locale}" dir="${dir}"><head>` +
      `<meta name="viewport" content="width=device-width, initial-scale=1">` +
      `<style>body { margin: 0; font: 16px sans-serif }</style>` +
      `</head><body><main><h1>Page</h1>${body}</main></body></html>`,
  );
}

test("a page in the project's locale without overflow passes", async ({
  page,
  siteLocale,
  checkPage,
}) => {
  await render(page, siteLocale, "<p>Fits the viewport.</p>");
  await checkPage();
});

test("the wrong direction fails", async ({ page, siteLocale, checkPage }) => {
  await render(page, siteLocale, "", siteLocale === "ar" ? "ltr" : "rtl");
  await expect(checkPage()).rejects.toThrow(/html\[dir\]/);
});

test("the wrong language fails", async ({ page, siteLocale, checkPage }) => {
  await render(page, siteLocale === "ar" ? "en" : "ar", "", directionOf(siteLocale));
  await expect(checkPage()).rejects.toThrow(/html\[lang\]/);
});

test("content wider than the viewport fails", async ({ page, siteLocale, checkPage }) => {
  await render(page, siteLocale, `<div class="wide" style="width: 2000px">Too wide</div>`);
  await expect(checkPage()).rejects.toThrow(/no horizontal overflow/);
  expect(await findHorizontalOverflow(page)).toEqual(
    expect.arrayContaining([expect.stringMatching(/^the page is \d+px wide/)]),
  );
});

// Overflow towards the inline start (left in LTR, right in RTL) can't be scrolled to, so the
// document never gets wider. Only the element scan sees it.
test("content pushed past the inline start fails", async ({ page, siteLocale, checkPage }) => {
  await render(page, siteLocale, `<div id="pushed" style="margin-inline-start: -80px">Cut</div>`);
  await expect(checkPage()).rejects.toThrow(/no horizontal overflow/);
  expect(await findHorizontalOverflow(page)).toEqual([expect.stringMatching(/^div#pushed spans/)]);
});

test("a physical offset past the edge fails", async ({ page, siteLocale, checkPage }) => {
  await render(page, siteLocale, `<div style="position: relative; left: -40px">Shifted</div>`);
  await expect(checkPage()).rejects.toThrow(/no horizontal overflow/);
});

test("content scrolled or clipped inside its own box passes", async ({
  page,
  siteLocale,
  checkPage,
}) => {
  await render(
    page,
    siteLocale,
    `<div style="overflow-x: auto"><div style="width: 2000px">Carousel</div></div>` +
      `<div style="overflow: hidden"><div style="margin-inline-start: -80px">Clipped</div></div>` +
      `<nav style="position: fixed; inset-inline-start: -300px; width: 280px">Closed drawer</nav>` +
      `<div hidden style="width: 2000px">Hidden</div>`,
  );
  await checkPage();
});
