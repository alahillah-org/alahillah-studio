// The installable app and its offline shell (P1-14 acceptance criterion 3, reworded 2026-10-12:
// Lighthouse 12+ has no PWA category). Chromium's own installability check over CDP, the processed
// manifest, the service worker in control, and an offline reload showing the shell with the
// offline message, in both languages. No sign-in needed: the shell is the same for everyone.
import { expect, test } from "@alahillah/config/playwright";
import arCommon from "@alahillah/i18n/messages/ar/common.json" with { type: "json" };
import arPortal from "@alahillah/i18n/messages/ar/portal.json" with { type: "json" };
import enCommon from "@alahillah/i18n/messages/en/common.json" with { type: "json" };
import enPortal from "@alahillah/i18n/messages/en/portal.json" with { type: "json" };
import type { Page } from "@playwright/test";

test.skip(!process.env["E2E_SUPABASE"], "needs the portal build (served with the local stack)");

const PORTAL = "http://127.0.0.1:3121";
const M = { en: enPortal, ar: arPortal };

async function openControlled(page: Page, locale: "en" | "ar") {
  await page.goto(`${PORTAL}/`);
  if (locale === "ar") await page.getByRole("button", { name: enCommon.language.ar }).click();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // The first visit installs the worker; from the next load on it controls the page.
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
}

test("the portal is installable, with its name and icons in the owner's language", async ({
  page,
  siteLocale,
}) => {
  await openControlled(page, siteLocale);
  const cdp = await page.context().newCDPSession(page);
  // Experimental CDP call; the manifest checks below are the stable part.
  const { installabilityErrors } = (await cdp.send("Page.getInstallabilityErrors")) as {
    installabilityErrors: { errorId: string }[];
  };
  expect(installabilityErrors).toEqual([]);

  const { url } = (await cdp.send("Page.getAppManifest")) as { url: string };
  expect(url).toBe(
    `${PORTAL}/${siteLocale === "ar" ? "manifest.ar.webmanifest" : "manifest.webmanifest"}`,
  );
  const manifest = (await (await page.request.get(url)).json()) as {
    id: string;
    name: string;
    short_name: string;
    start_url: string;
    scope: string;
    display: string;
    lang: string;
    dir: string;
    icons: { src: string; sizes: string; purpose?: string }[];
  };
  expect(manifest).toMatchObject({
    id: "/",
    name: M[siteLocale].documentTitle,
    short_name: M[siteLocale].appName,
    start_url: "/",
    scope: "/",
    display: "standalone",
    lang: siteLocale,
    dir: siteLocale === "ar" ? "rtl" : "ltr",
  });
  expect(manifest.icons.map((icon) => `${icon.sizes} ${icon.purpose ?? "any"}`)).toEqual([
    "192x192 any",
    "512x512 any",
    "512x512 maskable",
  ]);
  for (const icon of [...manifest.icons.map((i) => i.src), "/icons/apple-touch-icon-180.png"]) {
    const response = await page.request.get(`${PORTAL}${icon}`);
    expect(response.status(), icon).toBe(200);
    expect(response.headers()["content-type"], icon).toBe("image/png");
  }
});

test("offline, the portal still opens and says it is offline", async ({ page, siteLocale }) => {
  await openControlled(page, siteLocale);
  const m = M[siteLocale];
  const common = { en: enCommon, ar: arCommon }[siteLocale];
  await page.context().setOffline(true);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", siteLocale);
  await expect(page.getByTestId("offline-banner")).toHaveText(m.offline.shell);
  await expect(page.getByRole("heading", { name: m.signIn.title })).toBeVisible();
  // A client route works offline too (the worker answers navigations with the shell).
  await page.goto(`${PORTAL}/services`);
  await expect(page.getByTestId("offline-banner")).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.getByTestId("offline-banner")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: common.language[siteLocale === "en" ? "ar" : "en"] }),
  ).toBeVisible();
});

test("the service worker never caches Supabase or any other origin", async ({ page }) => {
  test.skip(test.info().project.name !== "en-desktop", "not about the screen: runs once");
  await openControlled(page, "en");
  const cached = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) urls.push(request.url);
    }
    return urls;
  });
  expect(cached.length).toBeGreaterThan(0);
  expect(cached.filter((url) => !url.startsWith(`${PORTAL}/`))).toEqual([]);
  expect(cached.filter((url) => /\/rest\/v1|\/auth\/v1|\/storage\/v1/.test(url))).toEqual([]);
});
