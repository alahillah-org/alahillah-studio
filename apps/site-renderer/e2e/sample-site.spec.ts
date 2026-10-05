// The sample site (fixtures/sample-snapshot.json) in each project's locale. Pages come from the
// snapshot, so every page it publishes is checked.
import { readFileSync } from "node:fs";
import {
  expect,
  expectLangDir,
  expectNoHorizontalOverflow,
  test,
} from "@alahillah/config/playwright";
import { pageHref, publishedPages } from "../lib/site.ts";
import { parseSnapshot } from "../lib/snapshot-schema.ts";

const snapshot = parseSnapshot(
  JSON.parse(readFileSync(new URL("../fixtures/sample-snapshot.json", import.meta.url), "utf8")),
);

function published(locale: "en" | "ar", id: string) {
  const page = publishedPages(snapshot, locale).find((p) => p.page.id === id);
  if (!page) throw new Error(`The sample snapshot does not publish "${id}" in ${locale}`);
  return page;
}

for (const { id } of snapshot.pages) {
  test(`page "${id}" renders in the project's locale`, async ({ page, siteLocale, checkPage }) => {
    const expected = published(siteLocale, id);
    await page.goto(pageHref(siteLocale, expected.path));
    await expect(page).toHaveTitle(expected.title);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("link", { name: expected.nav, exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await checkPage();
  });
}

test("the language switch opens the same page in the other locale", async ({
  page,
  siteLocale,
}) => {
  const other = siteLocale === "en" ? "ar" : "en";
  await page.goto(pageHref(siteLocale, published(siteLocale, "about").path));
  await page.locator(`a[hreflang="${other}"]`).click();
  await expect(page).toHaveURL(pageHref(other, published(other, "about").path));
  await expectLangDir(page, other);
  await expectNoHorizontalOverflow(page);
});

// The default pair (alexandria-noto-kufi): Arabic pages draw text in the Arabic families first,
// English pages in Inter. Checked on the computed style and on the faces the browser loaded.
const EXPECTED_FONTS = {
  en: { body: "Inter Variable", heading: "Inter Variable", sample: "a" },
  ar: { body: "Noto Kufi Arabic Variable", heading: "Alexandria Variable", sample: "ع" },
} as const;

test("text uses the self-hosted font pair of the page's language", async ({
  page,
  siteLocale,
  checkPage,
}) => {
  await page.goto(pageHref(siteLocale, []));
  await checkPage();
  const expected = EXPECTED_FONTS[siteLocale];
  const firstFamily = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((element) => getComputedStyle(element).fontFamily.split(",")[0]?.trim());
  expect(await firstFamily("body")).toBe(`"${expected.body}"`);
  expect(await firstFamily("h1")).toBe(`"${expected.heading}"`);

  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts]
      .filter((face) => face.status === "loaded")
      .map((face) => face.family);
  });
  expect(loaded).toEqual(expect.arrayContaining([expected.body, expected.heading]));
  // The face for this script's letters is self-hosted and loaded, not a system fallback.
  expect(
    await page.evaluate(([family, sample]) => document.fonts.check(`16px "${family}"`, sample), [
      expected.body,
      expected.sample,
    ] as const),
  ).toBe(true);
});

test("home page matches its baseline", async ({ page, siteLocale, checkPage }) => {
  await page.goto(pageHref(siteLocale, []));
  await checkPage();
  await expect(page).toHaveScreenshot("home.png", { fullPage: true });
});
