// The sample site (fixtures/sample-snapshot.json), built like a release and served as static files,
// in each project's locale: every page and service page, the language switch, the 404 page,
// images, fonts and accessibility (acceptance criteria 1 and 2).
import {
  expect,
  expectAccessible,
  expectLangDir,
  expectNoHorizontalOverflow,
  test,
} from "@alahillah/config/playwright";
import { contentRoutes, findRoute, hrefFor } from "../lib/routes.ts";
import { pageText, siteOrigin } from "../lib/seo.ts";
import { snapshot } from "./support.ts";

const ORIGIN = siteOrigin(snapshot) ?? "";

test("every page and service page renders in the project's language with its own SEO", async ({
  page,
  siteLocale,
  checkPage,
}) => {
  const routes = contentRoutes(snapshot, siteLocale);
  expect(routes.length).toBeGreaterThan(5);
  for (const route of routes) {
    const href = hrefFor(siteLocale, route.path);
    await page.goto(href);
    await expect(page, href).toHaveTitle(pageText(snapshot, route, { title: "" }).title);
    await expect(page.getByRole("heading", { level: 1 }), href).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]'), href).toHaveAttribute(
      "href",
      `${ORIGIN}${href}`,
    );
    await checkPage();
  }
});

test("the menu marks the current page, and the language switch opens the same page", async ({
  page,
  siteLocale,
}) => {
  const other = siteLocale === "en" ? "ar" : "en";
  await page.goto(hrefFor(siteLocale, ["about"]));
  // The wide-screen menu (hidden on phones, where the menu button shows the same links).
  await expect(page.locator('a[aria-current="page"]').first()).toHaveAttribute(
    "href",
    hrefFor(siteLocale, ["about"]),
  );
  await page.locator(`a[hreflang="${other}"]`).click();
  await expect(page).toHaveURL(hrefFor(other, ["about"]));
  await expectLangDir(page, other);
  await expectNoHorizontalOverflow(page);
});

test("a page missing in Arabic is not published there, and its switch goes home", async ({
  page,
  siteLocale,
}) => {
  if (siteLocale === "en") {
    await page.goto("/en/offers/");
    await page.locator('a[hreflang="ar"]').click();
    await expect(page).toHaveURL("/ar/");
  } else {
    const response = await page.goto("/ar/offers/");
    expect(response?.status()).toBe(404);
    // Optional text missing in Arabic hides only that element: the hero stays, its subtitle goes.
    await page.goto("/ar/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("خدمة متميزة بالقرب منك");
    await expect(page.getByText("Friendly experts")).toHaveCount(0);
  }
});

test("a service card opens the service's own page", async ({ page, siteLocale, checkPage }) => {
  await page.goto(hrefFor(siteLocale, []));
  const card = page.locator('[data-service-id="c1a2b3c4-d5e6-4f70-8a1b-2c3d4e5f6a70"]');
  await card.getByRole("link").click();
  const route = findRoute(snapshot, siteLocale, [
    "services",
    "c1a2b3c4-d5e6-4f70-8a1b-2c3d4e5f6a70",
  ]);
  if (route?.kind !== "service") throw new Error("the sample has the service page");
  await expect(page).toHaveURL(hrefFor(siteLocale, route.path));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(route.service.name);
  await checkPage();
});

test("the not-found page is in the project's language and kept out of search", async ({
  page,
  siteLocale,
  checkPage,
}) => {
  await page.goto(hrefFor(siteLocale, ["404"]));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    siteLocale === "ar" ? "الصفحة غير موجودة" : "Page not found",
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  await checkPage();
});

test("the home page carries the business's structured data in its language", async ({
  page,
  siteLocale,
}) => {
  await page.goto(hrefFor(siteLocale, []));
  const data = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}",
  ) as Record<string, unknown>;
  expect(data["@type"]).toBe("HomeAndConstructionBusiness");
  expect(data["name"]).toBe(siteLocale === "ar" ? "برايت كلين" : "Bright Clean");
  await page.goto(hrefFor(siteLocale, ["about"]));
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
});

test("photos come as AVIF variants sized for the screen, the hero first", async ({
  page,
  siteLocale,
}) => {
  await page.goto(hrefFor(siteLocale, []));
  const hero = page.locator('[data-section="Hero"] picture img');
  await expect(hero).toHaveAttribute("fetchpriority", "high");
  await expect(page.locator('[data-section="Hero"] picture source')).toHaveAttribute(
    "type",
    "image/avif",
  );
  await expect
    .poll(() => hero.evaluate((img: HTMLImageElement) => img.complete && img.currentSrc))
    .toMatch(/\/_img\/v1\/[0-9a-f]{20}\/[0-9]+\.avif$/);
  // A phone gets a narrower file than a laptop.
  const width = await hero.evaluate((img: HTMLImageElement) =>
    Number(/\/(\d+)\.avif$/.exec(img.currentSrc)?.[1]),
  );
  const viewport = page.viewportSize()?.width ?? 0;
  expect(width).toBeLessThanOrEqual(viewport < 768 ? 1080 : 1920);
});

test("a link button opens the other website safely, and company photos show (P1-17)", async ({
  page,
  siteLocale,
  checkPage,
}) => {
  await page.goto(hrefFor(siteLocale, ["our-work"]));
  await checkPage();
  const link = page.locator('[data-section="Hero"] a[href="https://example.com/app"]');
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await expect(link).toHaveAccessibleName(
    siteLocale === "ar"
      ? "شاهد تطبيقنا (يفتح موقعًا آخر في علامة تبويب جديدة)"
      : "See our app (opens another website in a new tab)",
  );
  // The gallery's company photos come from the release's own image variants.
  const photo = page.locator('[data-section="Gallery"] picture img').first();
  await expect
    .poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.currentSrc))
    .toMatch(/\/_img\/v1\/[0-9a-f]{20}\/[0-9]+\.(avif|jpg|webp)$/);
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
  await page.goto(hrefFor(siteLocale, []));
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
  expect(
    await page.evaluate(([family, sample]) => document.fonts.check(`16px "${family}"`, sample), [
      expected.body,
      expected.sample,
    ] as const),
  ).toBe(true);
});

test("pages pass the accessibility checks", async ({ page, siteLocale }) => {
  for (const path of [[], ["services"], ["contact"], ["our-work"]]) {
    await page.goto(hrefFor(siteLocale, path));
    // axe can't judge contrast on most Arabic text; the English projects check the same colours.
    await expectAccessible(page, siteLocale === "ar" ? { disableRules: ["color-contrast"] } : {});
  }
});

test("home page matches its baseline", async ({ page, siteLocale, checkPage }) => {
  await page.goto(hrefFor(siteLocale, []));
  await checkPage();
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot("home.png", { fullPage: true });
});

test("service page matches its baseline", async ({ page, siteLocale }) => {
  await page.goto(hrefFor(siteLocale, ["services", "c1a2b3c4-d5e6-4f70-8a1b-2c3d4e5f6a70"]));
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot("service.png", { fullPage: true });
});

test("the floating contact button shows on every page and never covers the footer (P1-19)", async ({
  page,
  siteLocale,
  checkPage,
}) => {
  await page.goto(`/${siteLocale}/`);
  const floating = page.locator("[data-floating-contact]");
  await expect(floating).toBeVisible();
  await expect(floating.getByRole("link")).toHaveCount(2); // WhatsApp and call ("both")
  // At the bottom of the page, the footer's last line sits above the button.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const footerText = page.locator("footer").getByText(/©/);
  const [button, text] = await Promise.all([floating.boundingBox(), footerText.boundingBox()]);
  if (!button || !text) throw new Error("not visible");
  expect(text.y + text.height).toBeLessThanOrEqual(button.y);
  // It sits at the inline end: right in English, left in Arabic.
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("no viewport");
  const centre = button.x + button.width / 2;
  expect(siteLocale === "ar" ? centre < viewport.width / 2 : centre > viewport.width / 2).toBe(
    true,
  );
  await checkPage();
});
