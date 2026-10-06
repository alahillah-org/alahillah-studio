import { expect, test } from "@alahillah/config/playwright";

// Signed out, the studio opens on its sign-in page (P1-07: every studio screen needs a staff
// session). The galleries stay open: see dev-ui.spec.ts and section-gallery.spec.ts.
test("signed out, the studio opens on the sign-in page without overflow", async ({
  page,
  checkPage,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page).toHaveTitle("Al Ahillah Studio");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in to the studio");
  await checkPage();
  await expect(page).toHaveScreenshot("sign-in.png", { fullPage: true });
});
