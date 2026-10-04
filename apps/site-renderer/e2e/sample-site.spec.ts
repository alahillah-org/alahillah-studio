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

test("home page matches its baseline", async ({ page, siteLocale, checkPage }) => {
  await page.goto(pageHref(siteLocale, []));
  await checkPage();
  await expect(page).toHaveScreenshot("home.png", { fullPage: true });
});
