// The UI kit gallery (/dev/ui/<locale>) in each project's language: the page, every overlay, the
// direction-aware behaviour of Radix, and keyboard focus (P1-03 acceptance criteria 3 and 4).
// Runs in all four projects: EN and AR, 360 and 1280 px.
import { directionOf, type Locale } from "@alahillah/i18n";
import arCommon from "@alahillah/i18n/messages/ar/common.json" with { type: "json" };
import arStudio from "@alahillah/i18n/messages/ar/studio.json" with { type: "json" };
import enCommon from "@alahillah/i18n/messages/en/common.json" with { type: "json" };
import enStudio from "@alahillah/i18n/messages/en/studio.json" with { type: "json" };
import {
  expect,
  expectAccessible,
  expectVisibleFocus,
  settle,
  test,
  type AccessibleOptions,
} from "@alahillah/config/playwright";
import type { Locator, Page } from "@playwright/test";

const TEXT = { en: enStudio.devUi, ar: arStudio.devUi };
const COMMON = { en: enCommon, ar: arCommon };
const ARABIC_INDIC_DIGITS = /[٠-٩۰-۹]/;

/** axe can't check the contrast of Arabic text: it reports nothing rather than a failure. */
function axeOptions(locale: Locale, options: AccessibleOptions = {}): AccessibleOptions {
  return locale === "ar"
    ? { ...options, disableRules: [...(options.disableRules ?? []), "color-contrast"] }
    : options;
}

/** Distance of a settled overlay from the left and right edges of the viewport. */
async function edges(page: Page, overlay: Locator) {
  await settle(page);
  const box = await overlay.boundingBox();
  if (!box) throw new Error("the overlay has no box");
  const width = page.viewportSize()?.width ?? 0;
  return { left: Math.round(box.x), right: Math.round(width - box.x - box.width), box, width };
}

/** The overlay sits inside the viewport (the shared overflow check skips fixed layers). */
function expectInsideViewport({ box, width }: Awaited<ReturnType<typeof edges>>) {
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
}

test.beforeEach(async ({ page, siteLocale, checkPage }) => {
  await page.goto(`/dev/ui/${siteLocale}`);
  await page.evaluate(() => document.fonts.ready);
  await checkPage();
});

test("the gallery shows every section in the page's language", async ({ page, siteLocale }) => {
  const t = TEXT[siteLocale];
  await expect(page).toHaveTitle(t.documentTitle);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.title);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(Object.values(t.sections));
  // Numbers, prices and dates in Western digits (ar-AE-u-nu-latn), plural rules per language.
  await expect(page.getByRole("tabpanel")).toContainText("3");
  expect(await page.locator("body").innerText()).not.toMatch(ARABIC_INDIC_DIGITS);
  await expectAccessible(page, axeOptions(siteLocale));
  await expect(page).toHaveScreenshot("gallery.png", { fullPage: true });
});

test("tabs follow the reading direction, for the arrow keys too", async ({ page, siteLocale }) => {
  const t = TEXT[siteLocale];
  // Radix reads the direction from the UiLocaleProvider, never from <html dir>.
  await expect(page.locator('[data-slot="tabs"]')).toHaveAttribute("dir", directionOf(siteLocale));
  await page.getByRole("tab", { name: t.tabs.new }).focus();
  await page.keyboard.press(siteLocale === "ar" ? "ArrowLeft" : "ArrowRight");
  await expect(page.getByRole("tab", { name: t.tabs.inProgress })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("tabpanel")).toHaveText(t.tabs.inProgressBody);
});

test("the select list opens in the page's direction and works with the keyboard", async ({
  page,
  siteLocale,
}) => {
  const t = TEXT[siteLocale];
  const trigger = page.getByRole("combobox", { name: t.choices.service.label });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const list = page.getByRole("listbox");
  await expect(list).toBeVisible();
  await expect(list).toHaveAttribute("dir", directionOf(siteLocale));
  // Radix hides the rest of the page while the list is open, so axe scans only the list.
  await expectAccessible(page, axeOptions(siteLocale, { include: ['[role="listbox"]'] }));
  await page.keyboard.press("ArrowDown");
  // The option the arrow keys reach is marked, not only tinted.
  await expectVisibleFocus(page.getByRole("option", { name: t.choices.service.maintenance }));
  await page.keyboard.press("Enter");
  await expect(list).toBeHidden();
  await expect(trigger).toHaveText(t.choices.service.maintenance);
  await expect(trigger).toBeFocused();
});

test("the dialog opens centred in the page's language and Escape returns focus", async ({
  page,
  siteLocale,
}) => {
  const t = TEXT[siteLocale];
  const trigger = page.getByRole("button", { name: t.dialog.open });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: t.dialog.title });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("dir", directionOf(siteLocale));
  await expect(dialog).toHaveAttribute("lang", siteLocale);
  await expect(dialog.getByRole("button", { name: COMMON[siteLocale].close })).toBeVisible();
  const position = await edges(page, dialog);
  expectInsideViewport(position);
  expect(Math.abs(position.left - position.right)).toBeLessThanOrEqual(1);
  await expectAccessible(page, axeOptions(siteLocale));
  await expect(page).toHaveScreenshot("dialog.png");

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

for (const side of ["start", "end"] as const) {
  test(`the ${side} sheet opens on the ${side} side of the reading direction`, async ({
    page,
    siteLocale,
  }) => {
    const t = TEXT[siteLocale];
    const trigger = page.getByRole("button", {
      name: side === "start" ? t.sheet.openStart : t.sheet.openEnd,
    });
    await trigger.click();
    const sheet = page.getByRole("dialog", { name: t.sheet.title });
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveAttribute("dir", directionOf(siteLocale));
    const position = await edges(page, sheet);
    expectInsideViewport(position);
    // Start is the left edge in English and the right edge in Arabic; end is the other one.
    const startIsLeft = siteLocale === "en";
    const onLeft = side === "start" ? startIsLeft : !startIsLeft;
    expect(onLeft ? position.left : position.right).toBe(0);
    expect(onLeft ? position.right : position.left).toBeGreaterThan(0);
    if (side === "end") {
      await expectAccessible(page, axeOptions(siteLocale));
      await expect(page).toHaveScreenshot("sheet-end.png");
    }

    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(trigger).toBeFocused();
  });
}

test("toasts appear at the bottom of the inline-end side", async ({ page, siteLocale }) => {
  const t = TEXT[siteLocale];
  await page.getByRole("button", { name: t.toast.show }).click();
  const toast = page.locator("[data-sonner-toast]").filter({ hasText: t.toast.title });
  await expect(toast).toHaveAttribute("data-mounted", "true");
  const toaster = page.locator("[data-sonner-toaster]");
  await expect(toaster).toHaveAttribute("dir", directionOf(siteLocale));
  await expect(toaster).toHaveAttribute("data-x-position", siteLocale === "ar" ? "left" : "right");
  await expect(page.getByRole("region", { name: COMMON[siteLocale].notifications })).toBeAttached();
  const position = await edges(page, toast);
  expectInsideViewport(position);
  const height = page.viewportSize()?.height ?? 0;
  expect(position.box.y + position.box.height).toBeGreaterThan(height / 2);
  // On phones the toast spans the width; on wider screens it sits in the inline-end corner.
  if (position.width >= 768) {
    expect(siteLocale === "ar" ? position.left : position.right).toBeLessThan(
      siteLocale === "ar" ? position.right : position.left,
    );
  }
  await expectAccessible(page, axeOptions(siteLocale));
});

test("every control shows a visible focus indicator when reached with Tab", async ({ page }) => {
  const reached: string[] = [];
  for (let step = 0; step < 60; step++) {
    await page.keyboard.press("Tab");
    // Each element once: stop when focus leaves the page or comes back to an element seen before.
    const role = await page.evaluate(() => {
      const element = document.activeElement;
      if (!element || element === document.body) return null;
      const seen = window as Window & { visitedByTab?: Element[] };
      seen.visitedByTab ??= [];
      if (seen.visitedByTab.includes(element)) return null;
      seen.visitedByTab.push(element);
      return element.getAttribute("role") ?? element.tagName.toLowerCase();
    });
    if (role === null) break;
    reached.push(role);
    await expectVisibleFocus(page.locator(":focus"));
  }
  // Buttons, inputs, select, checkbox, switch, overlay triggers, a tab, its panel, card and icons.
  expect(reached.length).toBeGreaterThanOrEqual(20);
  expect(reached).toEqual(
    expect.arrayContaining(["textarea", "combobox", "checkbox", "switch", "tab", "tabpanel"]),
  );
});

test("directional icons point along the reading direction", async ({ page, siteLocale }) => {
  const t = TEXT[siteLocale];
  const icon = page.getByRole("button", { name: t.text.next }).locator("svg");
  await expect(icon).toHaveCSS("rotate", siteLocale === "ar" ? "180deg" : "none");
});
