import { expect, test } from "@alahillah/config/playwright";

test("home page shows the studio heading without overflow", async ({ page, checkPage }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Al Ahillah Studio");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Al Ahillah Studio");
  await checkPage();
  await expect(page).toHaveScreenshot("home.png", { fullPage: true });
});
