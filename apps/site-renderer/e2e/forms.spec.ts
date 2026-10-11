// Request forms against a mocked api and a fake Turnstile (acceptance criterion 3): what the page
// sends, every answer in the page's language, the Turnstile token rules, keyboard and labels.
import { readFileSync } from "node:fs";
import type { Locale } from "@alahillah/i18n";
import { expect, expectAccessible, expectVisibleFocus, test } from "@alahillah/config/playwright";
import type { Page } from "@playwright/test";
import { hrefFor } from "../lib/routes.ts";
import { fakeTurnstile, mockApi, type Posted } from "./support.ts";

type Labels = Record<string, string>;
const LABELS: Record<Locale, Labels> = {
  en: JSON.parse(
    readFileSync(new URL("../../../packages/i18n/messages/en/site.json", import.meta.url), "utf8"),
  ).sections,
  ar: JSON.parse(
    readFileSync(new URL("../../../packages/i18n/messages/ar/site.json", import.meta.url), "utf8"),
  ).sections,
};

/** A UI string of the page's language (both catalogs have every key: catalogs.test.ts). */
function label(locale: Locale, key: string): string {
  const text = LABELS[locale][key];
  if (text === undefined) throw new Error(`no label ${key}`);
  return text;
}

const DEEP_CLEANING = "c1a2b3c4-d5e6-4f70-8a1b-2c3d4e5f6a70";
/** The api Worker's real thank-you (apps/api/src/http.ts): the page shows its own words instead. */
const THANKS = {
  en: "Thank you. We have received your request. Your reference is \u2066EQ-0042\u2069.",
  ar: "شكرًا لك. لقد استلمنا طلبك، ورقمه المرجعي هو \u2066EQ-0042\u2069.",
};
const created = (reference = "EQ-0042", message: unknown = THANKS) => ({
  status: 201,
  body: { number: 42, reference, message },
});
const refusal = (status: number, code: string, message?: unknown, fields?: string[]) => ({
  status,
  body: { error: { code, ...(message ? { message } : {}), ...(fields ? { fields } : {}) } },
});

/** The contact page's form, ready: the fake Turnstile has handed out its first token. */
async function openContact(page: Page, locale: Locale) {
  await fakeTurnstile(page);
  await page.goto(hrefFor(locale, ["contact"]));
  const form = page.locator('form[aria-labelledby="contact-form-heading"]');
  await form.scrollIntoViewIfNeeded();
  await expect(form.getByRole("button", { name: label(locale, "formSubmit") })).toBeEnabled();
  // The widget has handed out its first token.
  await expect
    .poll(() =>
      page.evaluate(() => window.__turnstileLog?.some((entry) => entry["call"] === "token")),
    )
    .toBe(true);
  return form;
}

async function fill(
  page: Page,
  locale: Locale,
  values: { name?: string; phone?: string; message?: string },
) {
  const l = (key: string) => label(locale, key);
  if (values.name !== undefined) await page.getByLabel(l("formName")).fill(values.name);
  if (values.phone !== undefined) await page.getByLabel(l("formPhone")).fill(values.phone);
  if (values.message !== undefined) await page.getByLabel(l("formMessage")).fill(values.message);
}

const summary = (page: Page) => page.locator("[data-error-summary]");

test.beforeEach(async ({ page }) => {
  // The fake's call log, readable from the page (support.ts records it on window.__turnstile).
  await page.addInitScript(() => {
    Object.defineProperty(window, "__turnstileLog", {
      get: () => (window as unknown as { __turnstile?: { log: unknown[] } }).__turnstile?.log,
    });
  });
});

test("an enquiry posts exactly the contract's fields and shows the request number", async ({
  page,
  siteLocale,
  checkPage,
}) => {
  const posted = await mockApi(page, () => created("EQ-0042"));
  await openContact(page, siteLocale);
  // Arabic keyboards type Arabic-Indic digits; WhatsApp pastes direction marks.
  await fill(page, siteLocale, {
    name: siteLocale === "ar" ? "عائشة خان" : "Aisha Khan",
    phone: siteLocale === "ar" ? "٠٥٠ ١٢٣ ٤٥٦٧" : "\u202a+971 50 123 4567\u202c",
    message: siteLocale === "ar" ? "أحتاج تنظيفًا يوم السبت." : "Saturday please.",
  });
  // The visitor sees the digits as 0–9 while typing, in the order typed.
  await expect(page.getByLabel(label(siteLocale, "formPhone"))).toHaveValue(
    siteLocale === "ar" ? "050 123 4567" : "\u202a+971 50 123 4567\u202c",
  );
  await page.getByRole("button", { name: label(siteLocale, "formSubmit") }).click();

  const success = page.getByRole("heading", { name: label(siteLocale, "formSuccessTitle") });
  await expect(success).toBeFocused();
  // One thank-you and one reference: the page's own words, not the api's repeat of both.
  await expect(page.getByText(label(siteLocale, "formSuccess"))).toBeVisible();
  await expect(page.getByText("EQ-0042")).toHaveCount(1);
  await expect(page.locator("bdi[data-reference]")).toHaveText("EQ-0042");
  await expect(page.locator("bdi[data-reference]")).toHaveAttribute("dir", "ltr");
  const followUp = page.getByRole("link", { name: label(siteLocale, "formWhatsAppFollowUp") });
  await expect(followUp).toHaveAttribute("href", /^https:\/\/wa\.me\/971501234567\?text=.*EQ-0042/);

  expect(posted).toHaveLength(1);
  const [request] = posted as [Posted];
  expect(request.path).toBe("/v1/forms/enquiry");
  expect(Object.keys(request.body).sort()).toEqual(
    [
      "consent_text_version",
      "customer_name",
      "elapsed_ms",
      "locale",
      "marketing_opt_in",
      "message",
      "phone",
      "turnstile_token",
      "website",
    ].sort(),
  );
  expect(request.body).toMatchObject({
    locale: siteLocale,
    phone: siteLocale === "ar" ? "050 123 4567" : "+971 50 123 4567",
    consent_text_version: "privacy-2026-10-11",
    marketing_opt_in: false,
    turnstile_token: "token-1",
    website: "",
  });
  expect(request.body["elapsed_ms"]).toBeGreaterThanOrEqual(3000);
  expect(Number.isInteger(request.body["elapsed_ms"])).toBe(true);
  const log = await page.evaluate(() => window.__turnstileLog);
  expect(log?.[0]).toMatchObject({
    call: "render",
    action: "enquiry",
    language: siteLocale,
    sitekey: "1x00000000000000000000AA",
    appearance: "interaction-only",
  });
  await checkPage();
});

test("a quote names the chosen service and posts to the quote form", async ({
  page,
  siteLocale,
}) => {
  const posted = await mockApi(page, () => created("QT-0042"));
  await fakeTurnstile(page);
  await page.goto(hrefFor(siteLocale, ["services", DEEP_CLEANING]));
  const l = (key: string) => label(siteLocale, key);
  await page.getByLabel(l("formName")).fill("Omar");
  await page.getByLabel(l("formPhone")).fill("+971 4 321 0987");
  await page.getByLabel(l("formService")).selectOption(DEEP_CLEANING);
  await page.getByRole("button", { name: l("formSubmit") }).click();
  await expect(page.locator("bdi[data-reference]")).toHaveText("QT-0042");
  expect(posted[0]?.path).toBe("/v1/forms/quote");
  expect(posted[0]?.body["service_id"]).toBe(DEEP_CLEANING);
});

test("the page's own checks explain every missing field before anything is sent", async ({
  page,
  siteLocale,
  checkPage,
}) => {
  const posted = await mockApi(page, () => created());
  await openContact(page, siteLocale);
  const l = (key: string) => label(siteLocale, key);
  await page.getByRole("button", { name: l("formSubmit") }).click();
  await expect(summary(page)).toBeFocused();
  await expect(summary(page).getByRole("heading")).toHaveText(l("formErrorSummary"));
  await checkPage();
  await expect(summary(page).getByRole("link")).toHaveText([
    l("formErrorName"),
    l("formErrorContact"),
  ]);
  const name = page.getByLabel(l("formName"));
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveAccessibleDescription(`${l("formErrorPrefix")} ${l("formErrorName")}`);
  // A summary link takes the visitor to the field.
  await summary(page)
    .getByRole("link", { name: l("formErrorName") })
    .click();
  await expect(name).toBeFocused();

  await fill(page, siteLocale, { name: "A", phone: "12" });
  await page.getByRole("button", { name: l("formSubmit") }).click();
  await expect(summary(page).getByRole("link")).toHaveText([l("formErrorPhone")]);
  expect(posted).toHaveLength(0);
  await expectAccessible(page, siteLocale === "ar" ? { disableRules: ["color-contrast"] } : {});
});

const ENGLISH_ONLY = "English text the Arabic page must never show";

test("every refusal from the api is explained in the page's language", async ({
  page,
  siteLocale,
}) => {
  const l = (key: string) => label(siteLocale, key);
  const answers = [
    // The api's own text, in both languages.
    refusal(400, "invalid_request", { en: "Check the phone number.", ar: "تحقق من رقم الهاتف." }, [
      "phone",
    ]),
    // Text only in English: the Arabic page uses its own, never the English.
    refusal(400, "rejected", { en: ENGLISH_ONLY }),
    refusal(403, "origin_not_allowed"),
    refusal(403, "form_unavailable"),
    refusal(429, "rate_limited"),
    refusal(503, "unavailable"),
    { status: 502, body: "<html>Bad gateway</html>" },
  ] as const;
  const expected = [
    siteLocale === "ar" ? "تحقق من رقم الهاتف." : "Check the phone number.",
    siteLocale === "ar" ? l("formErrorRejected") : ENGLISH_ONLY,
    l("formErrorUnavailable"),
    l("formErrorUnavailable"),
    l("formErrorRateLimited"),
    l("formErrorServer"),
    l("formErrorServer"),
  ];
  let index = 0;
  await mockApi(page, () => answers[index] ?? created());
  await openContact(page, siteLocale);
  await fill(page, siteLocale, { name: "Sara", phone: "+971 50 123 4567" });
  for (; index < answers.length; index += 1) {
    await page.getByRole("button", { name: l("formSubmit") }).click();
    await expect(summary(page)).toBeFocused();
    await expect(summary(page).locator("p").first()).toHaveText(expected[index] ?? "");
    if (siteLocale === "ar") await expect(page.getByText(ENGLISH_ONLY)).toHaveCount(0);
  }
  // The field the api named is marked, with the form's own label text.
  index = 0;
  await page.getByRole("button", { name: l("formSubmit") }).click();
  await expect(page.getByLabel(l("formPhone"))).toHaveAttribute("aria-invalid", "true");
});

test("a lost connection doesn't claim the request failed, and the data stays", async ({
  page,
  siteLocale,
}) => {
  await mockApi(page, () => "abort");
  await openContact(page, siteLocale);
  await fill(page, siteLocale, { name: "Sara", phone: "+971 50 123 4567" });
  await page.getByRole("button", { name: label(siteLocale, "formSubmit") }).click();
  await expect(summary(page)).toContainText(label(siteLocale, "formErrorNetwork"));
  await expect(page.getByLabel(label(siteLocale, "formName"))).toHaveValue("Sara");
});

test("the Turnstile token is kept while the form can be fixed, and renewed after a refusal", async ({
  page,
  siteLocale,
}) => {
  const posted = await mockApi(page, (_posted, count) =>
    count === 1
      ? refusal(400, "invalid_request", undefined, ["customer_name"])
      : count === 2
        ? refusal(429, "rate_limited")
        : created(),
  );
  await openContact(page, siteLocale);
  await fill(page, siteLocale, { name: "Sara", phone: "+971 50 123 4567" });
  const send = page.getByRole("button", { name: label(siteLocale, "formSubmit") });
  await send.click();
  await expect(summary(page)).toBeFocused();
  await send.click();
  await expect(summary(page)).toContainText(label(siteLocale, "formErrorRateLimited"));
  await send.click();
  await expect(page.locator("bdi[data-reference]")).toBeVisible();
  // invalid_request: the same token again; after rate_limited: reset, then a fresh token.
  expect(posted.map((entry) => entry.body["turnstile_token"])).toEqual([
    "token-1",
    "token-1",
    "token-2",
  ]);
});

test("a kept token that has expired is renewed and sent again once, by itself", async ({
  page,
  siteLocale,
}) => {
  const posted = await mockApi(page, (_posted, count) =>
    count === 1
      ? refusal(400, "invalid_request", undefined, ["message"])
      : count === 2
        ? refusal(403, "verification_failed")
        : created(),
  );
  await openContact(page, siteLocale);
  await fill(page, siteLocale, { name: "Sara", phone: "+971 50 123 4567" });
  const send = page.getByRole("button", { name: label(siteLocale, "formSubmit") });
  await send.click();
  await expect(summary(page)).toBeFocused();
  await send.click();
  await expect(page.locator("bdi[data-reference]")).toHaveText("EQ-0042");
  expect(posted.map((entry) => entry.body["turnstile_token"])).toEqual([
    "token-1",
    "token-1",
    "token-2",
  ]);
});

test("a Turnstile failure is explained, and nothing is sent without a token", async ({
  page,
  siteLocale,
}) => {
  const posted = await mockApi(page, () => created());
  await openContact(page, siteLocale);
  await page.evaluate(() =>
    (window as unknown as { __turnstile: { fail(c: string): void } }).__turnstile.fail("600010"),
  );
  await fill(page, siteLocale, { name: "Sara", phone: "+971 50 123 4567" });
  await page.getByRole("button", { name: label(siteLocale, "formSubmit") }).click();
  await expect(summary(page)).toContainText(label(siteLocale, "formErrorVerification"));
  expect(posted).toHaveLength(0);
});

test("the form works from the keyboard, with labels and a hidden honeypot", async ({
  page,
  siteLocale,
}) => {
  await openContact(page, siteLocale);
  const l = (key: string) => label(siteLocale, key);
  const name = page.getByLabel(l("formName"));
  await name.focus();
  const order = [
    l("formName"),
    l("formPhone"),
    l("formEmail"),
    l("formMessage"),
    l("formMarketing"),
  ];
  for (const label of order) {
    await expect(page.getByLabel(label ?? "")).toBeFocused();
    await expectVisibleFocus(page.locator(":focus"));
    await page.keyboard.press("Tab");
  }
  // The honeypot is skipped: the next stop is the send button.
  await expect(page.getByRole("button", { name: l("formSubmit") })).toBeFocused();
  await expect(page.locator('input[name="company_website"]')).toHaveAttribute("tabindex", "-1");
});

declare global {
  interface Window {
    __turnstileLog?: Record<string, unknown>[];
  }
}
