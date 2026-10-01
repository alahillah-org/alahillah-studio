import { expect, test, type Page } from "@playwright/test";

const EN_TITLE = "Spotless homes in Dubai";
const AR_TITLE = "منازل نظيفة تماماً في دبي";
const PREVIEW_FRAME = "#preview-frame"; // Puck's canvas iframe id (0.23)

/** True when the page or the canvas document scrolls horizontally. */
async function hasHorizontalOverflow(page: Page): Promise<boolean> {
  return page.evaluate((selector) => {
    const frame = document.querySelector<HTMLIFrameElement>(selector);
    if (!frame?.contentDocument) throw new Error(`canvas iframe ${selector} not found`);
    const overflows = (doc: Document) =>
      doc.documentElement.scrollWidth > doc.documentElement.clientWidth;
    return overflows(document) || overflows(frame.contentDocument);
  }, PREVIEW_FRAME);
}

/**
 * Clicks the EN/AR switch. In narrow windows Puck folds the header actions
 * behind its "Toggle menu bar" button, so open that first when it is shown.
 */
async function switchLocale(page: Page, locale: "en" | "ar"): Promise<void> {
  const button = page.getByTestId(`locale-${locale}`);
  if (!(await button.isVisible())) {
    await page.getByRole("button", { name: "Toggle menu bar" }).click();
  }
  await button.click();
}

async function storedDocument(page: Page): Promise<string> {
  return (await page.getByTestId("stored-json").textContent()) ?? "";
}

for (const approach of ["a", "b"] as const) {
  test(`approach ${approach}: canvas follows the EN/AR switch with lang and dir`, async ({
    page,
  }) => {
    await page.goto(`/spikes/puck-rtl?approach=${approach}`);
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.locator(PREVIEW_FRAME)).toBeAttached();
    const canvas = page.frameLocator(PREVIEW_FRAME);

    await expect(canvas.locator("h1")).toHaveText(EN_TITLE);
    await expect(canvas.locator("html")).toHaveAttribute("lang", "en");
    await expect(canvas.locator("html")).toHaveAttribute("dir", "ltr");
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await switchLocale(page, "ar");
    await expect(canvas.locator("h1")).toHaveText(AR_TITLE);
    await expect(canvas.locator("html")).toHaveAttribute("lang", "ar");
    await expect(canvas.locator("html")).toHaveAttribute("dir", "rtl");
    // Phone numbers stay left-to-right inside Arabic sections.
    await expect(canvas.locator('bdi[dir="ltr"]', { hasText: "+971 4 123 4567" })).toBeVisible();
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await switchLocale(page, "en");
    await expect(canvas.locator("h1")).toHaveText(EN_TITLE);
    await expect(canvas.locator("html")).toHaveAttribute("dir", "ltr");
    // Switching never drops either language from the stored document.
    const stored = await storedDocument(page);
    expect(stored).toContain(AR_TITLE);
    expect(stored).toContain(EN_TITLE);
  });

  test(
    `approach ${approach}: Arabic canvas has no overflow at 360, 768 and 1280`,
    { tag: "@desktop-only" },
    async ({ page }) => {
      await page.goto(`/spikes/puck-rtl?approach=${approach}`);
      const canvas = page.frameLocator(PREVIEW_FRAME);
      await switchLocale(page, "ar");
      await expect(canvas.locator("html")).toHaveAttribute("dir", "rtl");

      for (const width of [360, 768, 1280]) {
        await page.getByRole("button", { name: `Switch to ${width} viewport` }).click();
        await expect(page.locator(PREVIEW_FRAME)).toHaveJSProperty("offsetWidth", width);
        await expect(canvas.locator("html")).toHaveAttribute("dir", "rtl");
        expect(await hasHorizontalOverflow(page)).toBe(false);
      }
    },
  );
}

test(
  "approach b: an Arabic edit changes only the Arabic text",
  { tag: "@desktop-only" },
  async ({ page }) => {
    await page.goto("/spikes/puck-rtl?approach=b");
    const canvas = page.frameLocator(PREVIEW_FRAME);
    await switchLocale(page, "ar");
    await expect(canvas.locator("h1")).toHaveText(AR_TITLE);

    await canvas.locator("h1").click(); // selects the Hero
    const title = page
      .getByRole("textbox", { name: "Title", exact: true })
      .filter({ visible: true });
    await title.fill("عنوان جديد 2026");

    await expect(canvas.locator("h1")).toHaveText("عنوان جديد 2026");
    await expect
      .poll(async () => JSON.parse(await storedDocument(page)).content[0].props.title)
      .toEqual({ en: EN_TITLE, ar: "عنوان جديد 2026" });
  },
);
