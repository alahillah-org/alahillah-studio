// /dev/emails: the request emails as the api Worker sends them (P1-13, acceptance criterion 4):
// every email in its own frame, the Arabic ones right-to-left with their left-to-right values
// isolated.
import enStudio from "@alahillah/i18n/messages/en/studio.json" with { type: "json" };
import { expect, test } from "@alahillah/config/playwright";

const t = enStudio.devEmails;

test("previews each request email in English and Arabic, the Arabic ones right-to-left", async ({
  page,
  checkPage,
}) => {
  await page.goto("/dev/emails");
  await checkPage();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.title);
  // 2 samples × 2 templates × 2 languages.
  await expect(page.locator("iframe")).toHaveCount(8);

  const arabicOwner = page.frameLocator(
    `iframe[title="${t.sampleQuote} · ${t.ownerTemplate} · ${t.arabic}"]`,
  );
  await expect(arabicOwner.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(arabicOwner.locator("html")).toHaveAttribute("lang", "ar");
  await expect(arabicOwner.locator("bdi", { hasText: "QT-0042" }).first()).toBeVisible();
  await expect(
    arabicOwner.locator('bdi[dir="ltr"]', { hasText: "+971 55 555 0142" }),
  ).toBeVisible();

  const englishVisitor = page.frameLocator(
    `iframe[title="${t.sampleQuote} · ${t.visitorTemplate} · ${t.english}"]`,
  );
  await expect(englishVisitor.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(englishVisitor.getByRole("heading", { level: 1 })).toContainText("Thank you");

  // A test submission says so, in the subject too.
  await expect(
    page.getByTestId("email-subject").filter({ hasText: "[TEST]" }).first(),
  ).toBeVisible();
});
