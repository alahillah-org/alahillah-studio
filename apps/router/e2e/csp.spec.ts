// The router's CSP against the renderer's real pages (P1-12 acceptance criterion 2): the contact
// form's Turnstile script and frame, its post to the forms api, and the click-to-load map all
// pass, with no violation on any page. Turnstile, the api and OpenStreetMap are faked (no real
// calls to third parties), but the browser checks CSP before any request leaves, so the fakes
// do not weaken the check. A control proves violations are seen at all.
import { readFileSync } from "node:fs";
import type { Locale } from "@alahillah/i18n";
import { expect, test } from "@alahillah/config/playwright";
import type { Page } from "@playwright/test";
import { SAMPLE_FORMS_API } from "./sample.ts";

type Violation = { directive: string; blocked: string };

declare global {
  interface Window {
    __cspViolations: Violation[];
  }
}

/** The sections' UI strings of a locale (the same catalogs the renderer builds with). */
function labels(locale: Locale): Record<string, string> {
  const path = new URL(`../../../packages/i18n/messages/${locale}/site.json`, import.meta.url);
  return JSON.parse(readFileSync(path, "utf8")).sections;
}

/** Records every CSP violation of the page (and its frames) from the first script on. */
async function watchCsp(page: Page): Promise<() => Promise<Violation[]>> {
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      window.__cspViolations.push({
        directive: event.effectiveDirective,
        blocked: event.blockedURI,
      });
    });
  });
  return () => page.evaluate(() => window.__cspViolations);
}

/** Fakes for the third parties; returns the URLs each was asked for. */
async function fakeThirdParties(page: Page) {
  const asked: string[] = [];
  await page.route("https://challenges.cloudflare.com/**", async (route) => {
    asked.push(route.request().url());
    const script = route.request().url().includes("/turnstile/v0/api.js");
    await route.fulfill(
      script
        ? {
            contentType: "text/javascript",
            // Like the real api.js: render() puts the challenge in an iframe on this origin.
            body: `window.turnstile = {
              render(el, options) {
                const frame = document.createElement("iframe");
                frame.src = "https://challenges.cloudflare.com/cdn-cgi/challenge-platform/fake";
                el.appendChild(frame);
                setTimeout(() => options.callback("token-1"), 50);
                return "w1";
              },
              reset() {}, remove() {},
            };`,
          }
        : { contentType: "text/html", body: "<!doctype html><p>challenge</p>" },
    );
  });
  await page.route(`${SAMPLE_FORMS_API}/**`, async (route) => {
    asked.push(route.request().url());
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ number: 1, reference: "EQ-0001", message: null }),
    });
  });
  await page.route("https://www.openstreetmap.org/**", async (route) => {
    asked.push(route.request().url());
    await route.fulfill({ contentType: "text/html", body: "<!doctype html><p>map</p>" });
  });
  return asked;
}

test("pages are served with the router's CSP and load without a violation", async ({
  page,
  siteLocale,
  checkPage,
}) => {
  const violations = await watchCsp(page);
  await fakeThirdParties(page);
  for (const path of [`/${siteLocale}/`, `/${siteLocale}/services/`, `/${siteLocale}/contact/`]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    expect(await response?.headerValue("content-security-policy")).toContain(
      `connect-src 'self' ${SAMPLE_FORMS_API}`,
    );
    await page.evaluate(() => document.fonts.ready);
    await checkPage();
  }
  expect(await violations()).toEqual([]);
});

test("the contact form's Turnstile and api post, and the map, pass the CSP", async ({
  page,
  siteLocale,
  checkPage,
}) => {
  const violations = await watchCsp(page);
  const asked = await fakeThirdParties(page);
  await page.goto(`/${siteLocale}/contact/`);
  await checkPage();

  // Turnstile loads when the form is about to be used.
  const form = page.locator('form[aria-labelledby="contact-form-heading"]');
  await form.scrollIntoViewIfNeeded();
  await form.locator("input, textarea").first().focus();
  await expect
    .poll(() => asked.filter((url) => url.startsWith("https://challenges.cloudflare.com/")))
    .toHaveLength(2); // api.js and the challenge frame

  // Submit the real form: it posts with fetch() to the api origin the export was built with.
  const l = labels(siteLocale);
  await page.getByLabel(l["formName"] ?? "").fill(siteLocale === "ar" ? "عائشة خان" : "Aisha Khan");
  await page.getByLabel(l["formPhone"] ?? "").fill("050 123 4567");
  await page.getByRole("button", { name: l["formSubmit"] ?? "" }).click();
  await expect(page.getByRole("heading", { name: l["formSuccessTitle"] ?? "" })).toBeVisible({
    timeout: 15_000,
  });
  expect(asked.filter((url) => url.startsWith(`${SAMPLE_FORMS_API}/v1/forms/`))).toHaveLength(1);

  await page
    .getByRole("button", { name: l["showMap"] ?? "" })
    .first()
    .click();
  await expect(page.locator('iframe[src^="https://www.openstreetmap.org/"]')).toBeAttached();
  await expect
    .poll(() => asked.some((url) => url.startsWith("https://www.openstreetmap.org/export/embed")))
    .toBe(true);

  expect(await violations()).toEqual([]);
});

test("control: an origin the CSP does not list is blocked and reported", async ({ page }) => {
  const violations = await watchCsp(page);
  await fakeThirdParties(page);
  await page.goto("/en/");
  await page.evaluate(async () => {
    await fetch("https://evil.example/collect").catch(() => undefined);
    const script = document.createElement("script");
    script.src = "https://evil.example/x.js";
    document.head.appendChild(script);
  });
  await expect
    .poll(async () => (await violations()).map((v) => v.directive).sort())
    .toEqual(["connect-src", "script-src-elem"]);
});
