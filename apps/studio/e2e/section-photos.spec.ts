// Section photos and external links in the editor (P1-17), against the local Supabase stack:
// upload → pick → save → reload keeps the photo; a site without a company offers only sample
// pictures; a link button refuses an unsafe address and saves a safe one. The editor needs a
// laptop-wide window (see editor.spec.ts), so these are @desktop-only; Arabic is the edited language.
import { expect, test } from "@alahillah/config/playwright";
import type { Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createUser } from "../test/staff";
import { createSite, signIn, unique } from "./support";

test.skip(!process.env["E2E_SUPABASE"], "needs the local Supabase stack (pnpm db:start)");

const FRAME = "#preview-frame";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// A 1×1 PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

const siteDir = (slug: string) => path.join(process.env["E2E_STUDIO_ROOT"] ?? "", "sites", slug);
const homeFile = (slug: string) => path.join(siteDir(slug), "pages", "home.json");
type StoredPage = { puck: { content: { type: string; props: Record<string, unknown> }[] } };
const readJson = <T>(file: string) => JSON.parse(readFileSync(file, "utf8")) as T;
const heroOf = (slug: string) =>
  readJson<StoredPage>(homeFile(slug)).puck.content.find((section) => section.type === "Hero")
    ?.props ?? {};

async function newSite(page: Page): Promise<string> {
  await signIn(page, await createUser("staff", true));
  const slug = unique();
  await createSite(page, slug);
  await expect(page).toHaveURL(`/sites/${slug}/settings?created=1`);
  return slug;
}

/** Opens the home page and selects its hero (the starter's hero is a split layout with a photo). */
async function editHero(page: Page, slug: string) {
  await page.goto(`/sites/${slug}/pages/home/edit`);
  const canvas = page.frameLocator(FRAME);
  await expect(canvas.locator("h1").first()).toBeVisible();
  await canvas.locator("h1").first().click();
  return canvas;
}

// A photo field by its label: the hero has two since the brand work (its "Image" and the faint
// "Mark"), so "the visible one" is no longer unique.
const photoField = (page: Page, label: string) =>
  page
    .getByTestId("photo-field")
    .filter({ visible: true })
    .filter({ has: page.getByText(label, { exact: true }) });

async function switchTo(page: Page, locale: "en" | "ar") {
  await page.getByTestId(`locale-${locale}`).click();
  await expect(page.frameLocator(FRAME).locator("html")).toHaveAttribute("lang", locale);
}

async function save(page: Page) {
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("save-state")).toHaveText("All changes saved");
}

test(
  "upload a photo for the hero, describe it in both languages, pick again, save and reload",
  { tag: "@desktop-only" },
  async ({ page, checkPage }) => {
    const slug = await newSite(page);
    const canvas = await editHero(page, slug);
    const field = photoField(page, "Image");
    await expect(field).toHaveAttribute("data-photo-id", "placeholder:hero");

    // Upload: the catalog's checks first (a GIF is refused), then the real photo.
    await field.getByTestId("photo-upload-input").setInputFiles({
      name: "anim.gif",
      mimeType: "image/gif",
      buffer: Buffer.from("GIF89a\x01\x00\x01\x00\x00\x00\x00;", "latin1"),
    });
    await expect(page.getByText("Choose a JPEG, PNG or WebP photo.")).toBeVisible();
    await field
      .getByTestId("photo-upload-input")
      .setInputFiles({ name: "team.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByText("Photo uploaded.")).toBeVisible();
    await expect(field).toHaveAttribute("data-photo-id", UUID);
    const uploaded = (await field.getAttribute("data-photo-id")) ?? "";
    await expect(canvas.locator('[data-section="Hero"] img')).toHaveAttribute("src", /^blob:/);

    // Pick a sample picture, then the uploaded photo again from the company's photos.
    await field.getByRole("button", { name: "Choose a photo" }).click();
    await field.getByRole("button", { name: "Sample picture: about" }).click();
    await expect(field).toHaveAttribute("data-photo-id", "placeholder:about");
    await field.getByRole("button", { name: "Choose a photo" }).click();
    await field.getByRole("button", { name: "Company photo 1" }).click();
    await expect(field).toHaveAttribute("data-photo-id", uploaded);

    await field.getByLabel("Photo description (English)").fill("Our team at work");
    await expect(canvas.locator('[data-section="Hero"] img')).toHaveAttribute(
      "alt",
      "Our team at work",
    );

    await checkPage();

    await switchTo(page, "ar");
    await page.frameLocator(FRAME).locator("h1").first().click();
    const arabic = photoField(page, "Image");
    await expect(arabic.getByTestId("en-reference")).toHaveText("EN: Our team at work");
    await arabic.getByLabel("Photo description (Arabic)").fill("فريقنا أثناء العمل");

    // The same company photo as the header logo. The header is locked (Puck marks it
    // aria-disabled), so it is selected with a forced click, as in editor.spec.ts.
    const headerId = String(
      readJson<StoredPage>(homeFile(slug)).puck.content[0]?.props["id"] ?? "",
    );
    await page
      .frameLocator(FRAME)
      .locator(`[data-puck-component="${headerId}"]`)
      .click({ position: { x: 5, y: 5 }, force: true });
    const logo = photoField(page, "Logo");
    await logo.getByRole("button", { name: "Choose a photo" }).click();
    await logo.getByRole("button", { name: "Company photo 1" }).click();
    await expect(logo).toHaveAttribute("data-photo-id", uploaded);

    await save(page);
    const header = readJson<StoredPage>(homeFile(slug)).puck.content.find(
      (section) => section.type === "Header",
    );
    expect(header?.props["logo"]).toMatchObject({ photoId: uploaded });
    expect(heroOf(slug)["image"]).toEqual({
      photoId: uploaded,
      alt: { en: "Our team at work", ar: "فريقنا أثناء العمل" },
    });

    // A reload shows the stored photo through a signed link from the private bucket.
    await page.reload();
    const again = page.frameLocator(FRAME).locator('[data-section="Hero"] img');
    await expect(again).toHaveAttribute("src", /\/storage\/v1\/object\/sign\/photos\//);
    await expect(again).toHaveAttribute("alt", "Our team at work");
    await expect
      .poll(() => again.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
      .toBe(1);
  },
);

test(
  "a site without a company offers only sample pictures, and Checks blocks a foreign photo",
  { tag: "@desktop-only" },
  async ({ page }) => {
    const slug = await newSite(page);
    // Detach the site from its company on disk and point the hero at a photo it doesn't have.
    const siteFile = path.join(siteDir(slug), "site.json");
    const site = readJson<Record<string, unknown>>(siteFile);
    writeFileSync(siteFile, `${JSON.stringify({ ...site, companyId: null, status: "draft" })}\n`);
    const stored = readJson<StoredPage>(homeFile(slug));
    const foreign = randomUUID();
    for (const section of stored.puck.content) {
      if (section.type === "Hero") {
        section.props["image"] = { photoId: foreign, alt: { en: "Theirs", ar: "لهم" } };
      }
    }
    writeFileSync(homeFile(slug), `${JSON.stringify(stored)}\n`);

    await editHero(page, slug);
    const field = photoField(page, "Image");
    await expect(field.getByRole("alert")).toHaveText(/This photo isn't available/);
    await expect(field.getByRole("button", { name: "Upload a new photo" })).toHaveCount(0);
    await field.getByRole("button", { name: "Choose a photo" }).click();
    await expect(field.getByTestId("placeholders-only")).toBeVisible();
    await expect(field.getByRole("region", { name: "This company's photos" })).toHaveCount(0);

    await page.getByRole("button", { name: /^Checks/ }).click();
    await expect(
      page.getByTestId("checks").locator('[data-check="photo-not-company"]'),
    ).toContainText(foreign);
    await page.keyboard.press("Escape");

    // Choosing a sample picture clears the finding.
    await field.getByRole("button", { name: "Sample picture: hero" }).click();
    await expect(field).toHaveAttribute("data-photo-id", "placeholder:hero");
    await page.getByRole("button", { name: /^Checks/ }).click();
    await expect(
      page.getByTestId("checks").locator('[data-check="photo-not-company"]'),
    ).toHaveCount(0);
  },
);

test(
  "a hero button opens another website: unsafe addresses are flagged, a safe one is saved",
  { tag: "@desktop-only" },
  async ({ page }) => {
    const slug = await newSite(page);
    const canvas = await editHero(page, slug);
    await page.getByRole("combobox", { name: "Does", exact: true }).first().selectOption("link");
    const url = page
      .getByRole("textbox", { name: "Website address (for links), https://…", exact: true })
      .filter({ visible: true })
      .first();

    await url.fill("http://example.com");
    // Puck keeps a hidden copy of the fields panel: only the visible one counts.
    const problem = page.getByTestId("link-url-problem").filter({ visible: true });
    await expect(problem).toHaveText(
      "Enter the full address of a public website, starting with https://",
    );
    // The canvas never shows a button for an unsafe address.
    await expect(canvas.locator('a[href="http://example.com"]')).toHaveCount(0);
    await page.getByRole("button", { name: /^Checks/ }).click();
    await expect(page.getByTestId("checks").locator('[data-check="link-invalid"]')).toContainText(
      "http://example.com",
    );
    await page.keyboard.press("Escape");

    await url.fill("https://example.com");
    await expect(problem).toHaveCount(0);
    const link = canvas.locator('[data-section="Hero"] a[href="https://example.com"]');
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await expect(link).toHaveAttribute("target", "_blank");

    await save(page);
    expect(heroOf(slug)["primaryAction"]).toMatchObject({
      kind: "link",
      url: "https://example.com",
    });
  },
);
