// The section gallery (/gallery/<locale>, P1-06): every section × variant in the project's language
// and width (acceptance criterion 2), keyboard use of the header menu, FAQ and lightbox in both
// directions, and axe (criterion 3). Runs in all four projects: EN and AR, 360 and 1280 px.
import arSite from "@alahillah/i18n/messages/ar/site.json" with { type: "json" };
import enSite from "@alahillah/i18n/messages/en/site.json" with { type: "json" };
import { expect, expectAccessible, expectVisibleFocus, test } from "@alahillah/config/playwright";
import type { Page } from "@playwright/test";

const LABELS = { en: enSite.sections, ar: arSite.sections };
const ARABIC_INDIC_DIGITS = /[٠-٩۰-۹]/;

/** Every section × variant, as the gallery lists them (data-gallery-item="<Type>/<variant>"). */
const ITEMS = [
  "Header/inline",
  "Header/centered",
  "Header/contact-bar",
  "Hero/split",
  "Hero/background",
  "Hero/centered",
  "About/text-image",
  "About/highlights",
  "ServicesGrid/cards",
  "ServicesGrid/list",
  "ServiceDetail/standard",
  "Gallery/grid",
  "Gallery/carousel",
  "Testimonials/cards",
  "TrustStrip/row",
  "TrustStrip/cards",
  // P1-19 optional looks (appearance props and theme tokens).
  "About/highlights+icons+gradient",
  "About/highlights+numbered",
  "ServicesGrid/cards+auto+elevated",
  "Testimonials/cards+sample+auto",
  "Tokens/pill+compact+raised",
  "Tokens/square+airy+none",
  "FAQ/accordion",
  "HoursContactMap/split",
  "HoursContactMap/stacked",
  "ContactForm/standard",
  "QuoteForm/standard",
  "CTABand/primary",
  "CTABand/tint",
  "Footer/simple",
  "Footer/columns",
  "FloatingContact/both",
];

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;

test.beforeEach(async ({ page, siteLocale, checkPage }) => {
  await page.goto(`/gallery/${siteLocale}`);
  await page.evaluate(() => document.fonts.ready);
  await checkPage();
});

test("lists every section and variant, with Western digits and no axe violations", async ({
  page,
  siteLocale,
}) => {
  await expect(page.locator("[data-gallery-item]")).toHaveCount(ITEMS.length);
  for (const item of ITEMS)
    await expect(page.locator(`[data-gallery-item="${item}"]`)).toHaveCount(1);
  expect(await page.locator("main").innerText()).not.toMatch(ARABIC_INDIC_DIGITS);
  // Every rule but contrast, on the whole page.
  await expectAccessible(page, { disableRules: ["color-contrast"] });
  // Contrast: axe can't measure Arabic text (P1-03), nor text over a photo (the background hero) or
  // a gradient, so those are proven by unit tests instead (theme presets; the overlay's worst case in
  // packages/sections/src/hero/hero.test.tsx).
  if (siteLocale === "en") {
    await expectAccessible(page, {
      // The gradient background: axe can't measure text over a gradient, so its contrast is
      // proven by a unit test (packages/sections/src/core/appearance.test.tsx: it runs between the
      // theme's checked tint and white).
      include: ITEMS.filter(
        (item) => item !== "Hero/background" && item !== "About/highlights+icons+gradient",
      ).map((item) => `[data-gallery-item="${item}"]`),
    });
  }
});

for (const item of ITEMS) {
  test(`screenshot: ${item}`, async ({ page }) => {
    const target = page.locator(`[data-gallery-item="${item}"]`);
    await target.scrollIntoViewIfNeeded();
    // Lazy images below the fold: wait until every image shown in the item has loaded. Images in
    // a closed lightbox are lazy since P1-10 and never load until it opens (not in the shot).
    await target.evaluate((element) =>
      Promise.all(
        [...element.querySelectorAll("img")]
          .filter((img) => img.checkVisibility())
          .map((img) => img.decode().catch(() => undefined)),
      ),
    );
    await expect(target).toHaveScreenshot(`${item.replace("/", "-")}.png`);
  });
}

test("header menu: a disclosure that Escape closes, returning focus", async ({
  page,
  siteLocale,
}) => {
  const header = page.locator('[data-gallery-item="Header/inline"]');
  const button = header.getByRole("button", { name: LABELS[siteLocale].openMenu });
  if (!isMobile(page)) {
    // Wide screens show the links instead of the button.
    await expect(button).toBeHidden();
    await expect(header.getByRole("navigation").getByRole("link").first()).toBeVisible();
    return;
  }
  await button.focus();
  await expectVisibleFocus(button);
  await page.keyboard.press("Enter");
  const close = header.getByRole("button", { name: LABELS[siteLocale].closeMenu });
  await expect(close).toHaveAttribute("aria-expanded", "true");
  // Tab moves into the opened panel (the button's aria-controls), to its first link.
  const panelId = await close.getAttribute("aria-controls");
  const panel = page.locator(`[id="${panelId ?? ""}"]`);
  await expect(panel).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(panel.getByRole("link").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(button).toBeFocused();
});

test("FAQ: Enter opens an answer and opening another closes it", async ({ page }) => {
  const faq = page.locator('[data-gallery-item="FAQ/accordion"]');
  const [first, second] = [faq.locator("details").nth(0), faq.locator("details").nth(1)];
  await first.locator("summary").focus();
  await expectVisibleFocus(first.locator("summary"));
  await page.keyboard.press("Enter");
  await expect(first).toHaveAttribute("open", "");
  await second.locator("summary").focus();
  await page.keyboard.press("Space");
  await expect(second).toHaveAttribute("open", "");
  await expect(first).not.toHaveAttribute("open", "");
});

test("lightbox: arrow keys follow the reading direction, Escape returns focus", async ({
  page,
  siteLocale,
}) => {
  const labels = LABELS[siteLocale];
  const gallery = page.locator('[data-gallery-item="Gallery/grid"]');
  const thumbnail = gallery.getByRole("link").first();
  await thumbnail.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: labels.gallery });
  await expect(dialog).toBeVisible();
  const counter = dialog.locator("[aria-live]");
  await expect(counter).toHaveText(`${labels.photoCounter} 1 ${labels.of} 6`);
  // "Next" is → in English and ← in Arabic.
  const next = siteLocale === "ar" ? "ArrowLeft" : "ArrowRight";
  const previous = siteLocale === "ar" ? "ArrowRight" : "ArrowLeft";
  await page.keyboard.press(next);
  await expect(counter).toHaveText(`${labels.photoCounter} 2 ${labels.of} 6`);
  await page.keyboard.press(previous);
  await page.keyboard.press(previous);
  await expect(counter).toHaveText(`${labels.photoCounter} 6 ${labels.of} 6`);
  await expect(dialog.getByRole("button", { name: labels.closePhoto })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(thumbnail).toBeFocused();
});

test("map: nothing loads from OpenStreetMap until the visitor asks", async ({
  page,
  siteLocale,
}) => {
  // Listen from the start of a fresh load; abort the embed itself (no third-party calls in tests).
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.route("https://*.openstreetmap.org/**", (route) => route.abort());
  await page.reload();
  const section = page.locator('[data-gallery-item="HoursContactMap/split"]');
  await expect(section.locator("iframe")).toHaveCount(0);
  await expect(section).toContainText(LABELS[siteLocale].mapNotice);
  expect(requests.filter((url) => url.includes("openstreetmap.org"))).toEqual([]);

  await section.getByRole("button", { name: LABELS[siteLocale].showMap }).click();
  const frame = section.locator("iframe");
  await expect(frame).toHaveAttribute(
    "src",
    /^https:\/\/www\.openstreetmap\.org\/export\/embed\.html\?/,
  );
  await expect(frame).toHaveAttribute(
    "sandbox",
    "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox",
  );
  await expect(frame).toHaveAttribute("referrerpolicy", "no-referrer");
  // Keyboard focus moves to the map instead of falling back to the top of the page.
  await expect(frame).toBeFocused();
  expect(requests.some((url) => url.includes("openstreetmap.org"))).toBe(true);
});
