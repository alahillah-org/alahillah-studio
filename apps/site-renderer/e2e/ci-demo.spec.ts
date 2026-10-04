// TEMPORARY (P1-01 acceptance criterion 1): a failing browser test, reverted in the next commit.
import { expect, test } from "@alahillah/config/playwright";
import { pageHref } from "../lib/site.ts";

test("temporary failing browser test (P1-01 CI demo)", async ({ page, siteLocale }) => {
  await page.goto(pageHref(siteLocale, []));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Not on the page", {
    timeout: 2_000,
  });
});
