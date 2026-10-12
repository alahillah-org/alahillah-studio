// The My Business portal as an owner uses it (P1-14 acceptance criteria 1 and 2), against the
// local Supabase stack, in English and Arabic at 360 and 1280 px. Each test makes its own
// business and owner; the owner signs in with the code Mailpit caught, like on a phone.
import { expect, expectAccessible, test } from "@alahillah/config/playwright";
import arCatalog from "@alahillah/i18n/messages/ar/catalog.json" with { type: "json" };
import arCommon from "@alahillah/i18n/messages/ar/common.json" with { type: "json" };
import arPortal from "@alahillah/i18n/messages/ar/portal.json" with { type: "json" };
import enCatalog from "@alahillah/i18n/messages/en/catalog.json" with { type: "json" };
import enCommon from "@alahillah/i18n/messages/en/common.json" with { type: "json" };
import enPortal from "@alahillah/i18n/messages/en/portal.json" with { type: "json" };
import type { Page } from "@playwright/test";
import { localStack } from "../../../scripts/local-supabase.mjs";
import { msLeftInWindow, totp } from "../../../scripts/totp.mjs";
import { admin } from "./owner";
import {
  beginBuild,
  createBusiness,
  createOwner,
  createStaff,
  finishBuild,
  latestCode,
  ownerToken,
  submitQuote,
  type Business,
} from "./portal-data";

test.skip(!process.env["E2E_SUPABASE"], "needs the local Supabase stack (pnpm db:start)");
// Each test signs in through the email code, then works several screens.
test.describe.configure({ timeout: 90_000 });

export const PORTAL = "http://127.0.0.1:3121";
const M = {
  en: { portal: enPortal, catalog: enCatalog, common: enCommon },
  ar: { portal: arPortal, catalog: arCatalog, common: arCommon },
};
type Locale = keyof typeof M;

// The portal runs under its production CSP (headers.ts, sent by vite preview). Anything it blocks
// fails the test, except the one refusal we expect: Sonner's runtime <style> tag, whose rules are
// bundled instead (src/index.css; the toast assertion below proves they apply).
const cspViolations = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const violations: string[] = [];
  cspViolations.set(page, violations);
  page.on("console", (message) => {
    const text = message.text();
    if (/Content Security Policy/i.test(text) && !/inline style/i.test(text)) violations.push(text);
  });
});
test.afterEach(({ page }) => {
  expect(cspViolations.get(page) ?? [], "CSP violations").toEqual([]);
});

/** An ICU message with simple `{name}` arguments filled in and rich-text tags dropped. */
const fill = (message: string, values: Record<string, string | number> = {}) =>
  message.replace(/<\/?\w+>/g, "").replace(/\{(\w+)\}/g, (_, key: string) => String(values[key]));

/** Opens the portal, picks the language before signing in, and signs in with the emailed code. */
async function signIn(page: Page, email: string, locale: Locale) {
  await page.goto(`${PORTAL}/`);
  if (locale === "ar") {
    await page.getByRole("button", { name: enCommon.language.ar }).click();
  }
  const m = M[locale].portal;
  await expect(page.getByRole("heading", { name: m.signIn.title })).toBeVisible();
  await page.getByLabel(m.signIn.emailLabel).fill(email);
  const sentAt = Date.now();
  await page.getByRole("button", { name: m.signIn.sendCode }).click();
  await expect(page.getByLabel(m.signIn.codeLabel)).toBeFocused();
  await page.getByLabel(m.signIn.codeLabel).fill(await latestCode(email, sentAt));
  await page.getByRole("button", { name: m.signIn.verifyCode }).click();
}

async function skipTour(page: Page, locale: Locale) {
  const m = M[locale].portal.onboarding;
  await expect(page.getByRole("dialog", { name: m.title })).toBeVisible();
  await page.getByRole("button", { name: m.skip }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("an owner signs in with a code, works a quote request and sees the website update", async ({
  page,
  siteLocale,
  checkPage,
}, testInfo) => {
  const m = M[siteLocale].portal;
  const business: Business = await createBusiness("flow");
  const owner = await createOwner(business.companyId);
  // The visitor wrote in the other language from the owner's, to show the message follows them.
  const visitorLocale: Locale = siteLocale === "en" ? "ar" : "en";
  const request = await submitQuote(business, {
    name: "Sara Ahmed",
    phone: "050 123 4567",
    locale: visitorLocale,
    message: "Two carpets, this week please.",
  });
  const reference = `QT-${String(request.number).padStart(4, "0")}`;

  await signIn(page, owner.email, siteLocale);
  // First sign-in: the short tour, ending with "add to home screen".
  const tour = m.onboarding;
  await expect(page.getByRole("dialog", { name: tour.title })).toBeVisible();
  for (let step = 0; step < 3; step++) await page.getByRole("button", { name: tour.next }).click();
  await expect(page.getByText(tour.installIos)).toBeVisible();
  await page.getByRole("button", { name: tour.done }).click();
  await checkPage();

  // Requests: New, with the reference, name, type and when it arrived.
  const item = page.getByRole("link", { name: new RegExp(reference) });
  await expect(item).toContainText("Sara Ahmed");
  await expect(item).toContainText(m.requests.type.quote);
  await expect(item.locator("time")).toHaveAttribute("datetime", /.+/);
  await expectAccessible(page);
  await item.click();

  // Detail: only the allowed next statuses are offered.
  await expect(
    page.getByRole("heading", { name: fill(m.request.title, { reference }) }),
  ).toBeVisible();
  const statusButtons = page
    .getByRole("region", { name: m.request.statusTitle })
    .getByRole("button");
  await expect(statusButtons).toHaveText([
    m.request.setStatus.contacted,
    m.request.setStatus.cancelled,
  ]);

  // One-tap WhatsApp: the international number and the message in the visitor's language.
  const visitor = M[visitorLocale].portal;
  const company = visitorLocale === "ar" ? "برايت كلين" : "Bright Clean";
  const ref = visitorLocale === "ar" ? `\u2066${reference}\u2069` : reference;
  const whatsapp = page.getByRole("link", {
    name: fill(m.request.whatsappLabel, { name: "Sara Ahmed" }),
  });
  await expect(whatsapp).toHaveAttribute(
    "href",
    `https://wa.me/971501234567?text=${encodeURIComponent(
      fill(visitor.whatsappMessage, { name: "Sara Ahmed", company, reference: ref }),
    )}`,
  );
  await expect(whatsapp).toHaveAttribute("target", "_blank");
  await expect(
    page.getByRole("link", { name: fill(m.request.callLabel, { name: "Sara Ahmed" }) }),
  ).toHaveAttribute("href", "tel:+971501234567");
  await checkPage();
  await expectAccessible(page);

  await page.getByRole("button", { name: m.request.setStatus.contacted }).click();
  await expect(
    page.getByText(fill(m.request.statusChanged, { status: m.requests.status.contacted })),
  ).toBeVisible();
  // The toast sits fixed on screen (Sonner's bundled stylesheet applies under the CSP).
  await expect(page.locator("[data-sonner-toaster]")).toHaveCSS("position", "fixed");
  await expect(statusButtons).toHaveText([
    m.request.setStatus.completed,
    m.request.setStatus.cancelled,
  ]);

  // A note, then the history shows it with the status change.
  await page.getByLabel(m.request.noteLabel).fill("Called, visiting Thursday.");
  await page.getByRole("button", { name: m.request.saveNote }).click();
  await expect(page.getByText(m.request.noteSaved)).toBeVisible();
  const history = page.getByRole("region", { name: m.request.notesTitle });
  await expect(history.getByText("Called, visiting Thursday.")).toBeVisible();
  await expect(
    history.getByText(fill(m.request.history.status, { status: m.requests.status.contacted })),
  ).toBeVisible();
  await expect(history.getByText(m.request.history.received)).toBeVisible();
  const events = await admin(
    `/rest/v1/request_events?request_id=eq.${request.id}&select=from_status,to_status,note,actor_id&order=at`,
  );
  expect(events).toEqual([
    { from_status: null, to_status: "new", note: null, actor_id: null },
    { from_status: "new", to_status: "contacted", note: null, actor_id: owner.id },
    { from_status: null, to_status: null, note: "Called, visiting Thursday.", actor_id: owner.id },
  ]);

  // The request moved to In progress.
  await page.getByRole("link", { name: m.request.back }).click();
  await expect(page.getByRole("link", { name: m.requests.filters.active })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByRole("link", { name: new RegExp(reference) })).toBeVisible();

  // Services: edit one; the website status follows the (mocked) build.
  const c = M[siteLocale].catalog;
  await page
    .getByRole("navigation", { name: m.nav.label })
    .getByRole("link", { name: m.nav.services })
    .click();
  const serviceName = siteLocale === "ar" ? "تنظيف السجاد" : "Carpet cleaning";
  await page.getByRole("button", { name: fill(c.editItem, { name: serviceName }) }).click();
  await page
    .getByLabel(`${c.fields.name} (${c.english})`, { exact: true })
    .fill("Deep carpet cleaning");
  await page.getByRole("button", { name: c.save, exact: true }).click();
  await expect(page.locator('[data-service="Deep carpet cleaning"]')).toBeVisible();

  const status = page.getByTestId("site-status");
  await expect(status).toHaveAttribute("data-status", "pending");
  await expect(status).toHaveText(m.status.pending);
  await checkPage();

  const runId = 1000 + testInfo.parallelIndex * 10 + testInfo.repeatEachIndex + 2;
  const version = await beginBuild(business, runId);
  await expect(status).toHaveAttribute("data-status", "updating", { timeout: 15_000 });
  await expect(status).toHaveText(m.status.updating);
  await finishBuild(business, runId, version);
  await expect(status).toHaveAttribute("data-status", "updated", { timeout: 15_000 });
  await expect(status).toContainText(
    fill(m.status.updated, { when: "" }).replace(/\.$/, "").trim(),
  );
  await expectAccessible(page);
});

test("a wrong code gets a clear message in the owner's language", async ({ page, siteLocale }) => {
  const m = M[siteLocale].portal;
  const business = await createBusiness("code");
  const owner = await createOwner(business.companyId);
  await page.goto(`${PORTAL}/`);
  if (siteLocale === "ar") await page.getByRole("button", { name: enCommon.language.ar }).click();
  await page.getByLabel(m.signIn.emailLabel).fill(owner.email);
  const sentAt = Date.now();
  await page.getByRole("button", { name: m.signIn.sendCode }).click();
  const real = await latestCode(owner.email, sentAt);
  const wrong = real === "000000" ? "111111" : "000000";
  await page.getByLabel(m.signIn.codeLabel).fill(wrong);
  await page.getByRole("button", { name: m.signIn.verifyCode }).click();
  await expect(page.getByRole("alert")).toHaveText(m.errors.codeInvalid);
  await page.getByLabel(m.signIn.codeLabel).fill("12");
  await page.getByRole("button", { name: m.signIn.verifyCode }).click();
  await expect(page.getByRole("alert")).toHaveText(m.errors.codeFormat);
  // The language was remembered: a reload keeps it before anyone signs in.
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", siteLocale);
  await expect(page.getByRole("heading", { name: m.signIn.title })).toBeVisible();
});

test("an owner of two businesses switches between them; signing out leaves nothing behind", async ({
  page,
  siteLocale,
  checkPage,
}) => {
  const m = M[siteLocale].portal;
  const first = await createBusiness("one");
  const second = await createBusiness("two");
  await admin(`/rest/v1/companies?id=eq.${second.companyId}`, {
    method: "PATCH",
    body: { name: { en: "Second Shop", ar: "المتجر الثاني" } },
  });
  const owner = await createOwner(first.companyId, second.companyId);
  await submitQuote(first, { name: "First Visitor", phone: "+971 50 000 0001", locale: "en" });
  const secondRequest = await submitQuote(second, {
    name: "Second Visitor",
    phone: "+971 50 000 0002",
    locale: "en",
  });

  await signIn(page, owner.email, siteLocale);
  await skipTour(page, siteLocale);
  const switcher = page.getByLabel(m.company.label);
  await expect(switcher.locator("option")).toHaveCount(2);
  await switcher.selectOption(first.companyId);
  await expect(page.getByText("First Visitor")).toBeVisible();
  await expect(page.getByText("Second Visitor")).toHaveCount(0);
  await switcher.selectOption(second.companyId);
  await expect(page.getByText("Second Visitor")).toBeVisible();
  await expect(page.getByText("First Visitor")).toHaveCount(0);
  await checkPage();

  // An alert email's link to B's request, opened while A is selected: the portal moves to B, so
  // the names and the WhatsApp text are B's, never A's.
  await switcher.selectOption(first.companyId);
  await expect(page.getByText("First Visitor")).toBeVisible();
  await page.goto(`${PORTAL}/requests/${secondRequest.id}`);
  await expect(switcher).toHaveValue(second.companyId);
  const whatsapp = page.getByRole("link", {
    name: fill(m.request.whatsappLabel, { name: "Second Visitor" }),
  });
  await expect(whatsapp).toHaveAttribute(
    "href",
    `https://wa.me/971500000002?text=${encodeURIComponent(
      fill(enPortal.whatsappMessage, {
        name: "Second Visitor",
        company: "Second Shop",
        reference: `QT-${String(secondRequest.number).padStart(4, "0")}`,
      }),
    )}`,
  );

  await page.getByRole("button", { name: m.account.menu }).click();
  await page.getByRole("button", { name: m.account.signOut, exact: true }).click();
  await expect(page.getByRole("heading", { name: m.signIn.title })).toBeVisible();
  const stored = await page.evaluate(() => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
  }));
  expect(stored.local.filter((key) => key.startsWith("sb-") || key === "portal.company")).toEqual(
    [],
  );
  expect(stored.session).toEqual([]);
  // Back does not bring the business's data back.
  await page.goBack();
  await expect(page.getByText("Second Visitor")).toHaveCount(0);
});

test("owner A can't reach business B through the portal", async ({ page, siteLocale }) => {
  const m = M[siteLocale].portal;
  const a = await createBusiness("iso-a");
  const b = await createBusiness("iso-b");
  const theirs = await submitQuote(b, {
    name: "B Visitor",
    phone: "+971 50 000 0003",
    locale: "en",
  });
  const owner = await createOwner(a.companyId);
  await signIn(page, owner.email, siteLocale);
  await skipTour(page, siteLocale);
  // A's portal: no switcher (one business), and B's request by its URL is "not found".
  await expect(page.getByLabel(m.company.label)).toHaveCount(0);
  await page.goto(`${PORTAL}/requests/${theirs.id}`);
  await expect(page.getByText(m.request.notFound)).toBeVisible();
  await expect(page.getByText("B Visitor")).toHaveCount(0);
});

// Crafted requests with owner A's real token (acceptance criterion 2): RLS is the boundary, not
// the portal. Not about the screen, so it runs once.
test("owner A's token can't read or change business B's data through the API", async () => {
  test.skip(test.info().project.name !== "en-desktop", "API only: runs in one project");
  const { url, publishableKey } = localStack();
  const a = await createBusiness("api-a");
  const b = await createBusiness("api-b");
  const theirs = await submitQuote(b, {
    name: "B Visitor",
    phone: "+971 50 000 0004",
    locale: "en",
  });
  const token = await ownerToken(a.companyId);
  const call = (path: string, init: { method?: string; body?: unknown } = {}) =>
    fetch(`${url}${path}`, {
      method: init.method ?? "GET",
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });

  for (const path of [
    `/rest/v1/requests?company_id=eq.${b.companyId}&select=id`,
    `/rest/v1/requests?id=eq.${theirs.id}&select=id,customer_name,phone`,
    `/rest/v1/request_events?request_id=eq.${theirs.id}&select=id`,
    `/rest/v1/sites?company_id=eq.${b.companyId}&select=id`,
    `/rest/v1/services?company_id=eq.${b.companyId}&select=id`,
    `/rest/v1/companies?id=eq.${b.companyId}&select=id`,
  ]) {
    const response = await call(path);
    expect(response.status, path).toBe(200);
    expect(await response.json(), path).toEqual([]);
  }

  const status = await call("/rest/v1/rpc/set_request_status", {
    method: "POST",
    body: { p_request_id: theirs.id, p_to_status: "contacted" },
  });
  expect(status.ok).toBe(false);
  const note = await call("/rest/v1/request_events", {
    method: "POST",
    body: { request_id: theirs.id, company_id: b.companyId, note: "sneaky" },
  });
  expect(note.ok).toBe(false);
  const edit = await call(`/rest/v1/services?company_id=eq.${b.companyId}`, {
    method: "PATCH",
    body: { name: { en: "Hacked", ar: "مخترق" } },
  });
  expect(await edit.json()).toEqual([]);

  // B's data is untouched.
  expect(await admin(`/rest/v1/requests?id=eq.${theirs.id}&select=status`)).toEqual([
    { status: "new" },
  ]);
  expect(await admin(`/rest/v1/request_events?request_id=eq.${theirs.id}&select=note`)).toEqual([
    { note: null },
  ]);
  expect(await admin(`/rest/v1/services?company_id=eq.${b.companyId}&select=name`)).toEqual([
    { name: { en: "Carpet cleaning", ar: "تنظيف السجاد" } },
  ]);
});

test("agency staff sign in with password and authenticator, and see every business", async ({
  page,
  siteLocale,
  checkPage,
}) => {
  const m = M[siteLocale].portal;
  const first = await createBusiness("staff-a");
  const second = await createBusiness("staff-b");
  const staff = await createStaff();
  await page.goto(`${PORTAL}/`);
  if (siteLocale === "ar") await page.getByRole("button", { name: enCommon.language.ar }).click();
  await page.getByRole("link", { name: m.signIn.staffLink }).click();
  await expect(page.getByRole("heading", { name: m.staff.title })).toBeVisible();
  await page.getByLabel(m.staff.email).fill(staff.email);
  await page.getByLabel(m.staff.password).fill(staff.password);
  await page.getByRole("button", { name: m.staff.continue }).click();
  // The enrolment used the current 30 s code: wait for the next one.
  await page.waitForTimeout(msLeftInWindow() + 500);
  await page.getByLabel(m.staff.code).fill(totp(staff.secret));
  await page.getByRole("button", { name: m.staff.verify }).click();
  await skipTour(page, siteLocale);

  // aal2: RLS opens every business; the switcher lists both new ones and says it's the agency view.
  const switcher = page.getByLabel(m.company.label);
  await expect(switcher.locator(`option[value="${first.companyId}"]`)).toHaveCount(1);
  await expect(switcher.locator(`option[value="${second.companyId}"]`)).toHaveCount(1);
  await expect(page.getByText(m.company.agencyView)).toBeVisible();
  await checkPage();
});
