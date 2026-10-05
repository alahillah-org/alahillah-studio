// /dev/ui: the English and Arabic galleries side by side, each a real page in its own frame.
import arStudio from "@alahillah/i18n/messages/ar/studio.json" with { type: "json" };
import enStudio from "@alahillah/i18n/messages/en/studio.json" with { type: "json" };
import { expect, test } from "@alahillah/config/playwright";

test("shows the English and Arabic galleries, each with its own lang and dir", async ({
  page,
  checkPage,
}) => {
  await page.goto("/dev/ui");
  await checkPage();
  const t = enStudio.devUi.sideBySide;
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.title);
  for (const [title, lang, dir, heading] of [
    [t.englishFrame, "en", "ltr", enStudio.devUi.title],
    [t.arabicFrame, "ar", "rtl", arStudio.devUi.title],
  ] as const) {
    const frame = page.frameLocator(`iframe[title="${title}"]`);
    await expect(frame.locator("html")).toHaveAttribute("lang", lang);
    await expect(frame.locator("html")).toHaveAttribute("dir", dir);
    await expect(frame.getByRole("heading", { level: 1 })).toHaveText(heading);
  }
});
