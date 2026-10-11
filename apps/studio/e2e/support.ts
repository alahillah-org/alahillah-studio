// Shared steps for the studio e2e that need the local Supabase stack (P1-07, P1-08): staff
// sign-in with TOTP and "Use template".
import { expect } from "@alahillah/config/playwright";
import type { Page } from "@playwright/test";
import { freshWindow, totp } from "../../../scripts/totp.mjs";
import { admin, type TestUser } from "../test/staff";

/** The studio's own alerts (Next's route announcer is a role="alert" too). */
export const alert = (page: Page, text: string) =>
  page.getByRole("alert").filter({ hasText: text });
export const unique = () =>
  `e2e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export async function signInWithPassword(page: Page, user: TestUser) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Continue" }).click();
}

/** Password, then TOTP enrolment (first sign-in): the session is aal2. */
export async function signIn(page: Page, user: TestUser) {
  await signInWithPassword(page, user);
  const secret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
  await expect(page.getByLabel("6-digit code")).toHaveValue("");
  await freshWindow();
  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1, name: "Library" })).toBeVisible();
}

export async function companies(slug: string) {
  return (await admin(`/rest/v1/companies?slug=eq.${slug}&select=id`)) as { id: string }[];
}

export async function createSite(page: Page, slug: string) {
  await page.goto("/new?template=starter");
  // The template list loads from the server first.
  await expect(page.getByLabel("Template")).toHaveValue("starter");
  await page.getByLabel("Company name (English)").fill("Bright Clean");
  await page.getByLabel("Company name (Arabic)").fill("برايت كلين");
  await page.getByLabel("Site address name (slug)").fill(slug);
  await page.getByLabel("Phone").fill("+971 4 123 4567");
  await page.getByRole("button", { name: "Create site" }).click();
}
