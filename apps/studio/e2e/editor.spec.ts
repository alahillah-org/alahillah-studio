// The visual editor (P1-09) against the local Supabase stack: editing a page in English and Arabic,
// saving valid files, the checks, the Arabic canvas and "Upgrade section". English projects only
// (the studio interface is English, plan §15.4). The editor's three panels need a laptop-wide
// window, so every test is @desktop-only; phone and tablet widths are Puck's own canvas viewports.
import { loadSite } from "@alahillah/engine/node";
import {
  expect,
  expectNoHorizontalOverflow,
  pinnedBrowser,
  test,
} from "@alahillah/config/playwright";
import type { FrameLocator, Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as prettier from "prettier";
import { editorRegistry } from "../lib/editor/sections";
import { createUser } from "../test/staff";
import { createSite, signIn, unique } from "./support";

test.skip(!process.env["E2E_SUPABASE"], "needs the local Supabase stack (pnpm db:start)");

const FRAME = "#preview-frame"; // Puck's canvas iframe (0.23)
const root = () => process.env["E2E_STUDIO_ROOT"] ?? "";
const siteDir = (slug: string) => path.join(root(), "sites", slug);
const pageFile = (slug: string, id: string) => path.join(siteDir(slug), "pages", `${id}.json`);
const readPage = (slug: string, id: string) =>
  JSON.parse(readFileSync(pageFile(slug, id), "utf8")) as {
    puck: { content: { type: string; props: Record<string, unknown> }[] };
    slug: Record<string, string>;
    seo: Record<string, { title: string; description: string }>;
  };

/** A signed-in staff user with a fresh site made from the starter template. */
async function newSite(page: Page): Promise<string> {
  await signIn(page, await createUser("staff", true));
  const slug = unique();
  await createSite(page, slug);
  await expect(page).toHaveURL(`/sites/${slug}/settings?created=1`);
  return slug;
}

async function openEditor(page: Page, slug: string, pageId = "home"): Promise<FrameLocator> {
  await page.goto(`/sites/${slug}/pages/${pageId}/edit`);
  const canvas = page.frameLocator(FRAME);
  await expect(canvas.locator("h1").first()).toBeVisible();
  return canvas;
}

/** A sidebar text field of the selected section (Puck labels fields by their Puck label). */
const field = (page: Page, label: string) =>
  page.getByRole("textbox", { name: label, exact: true }).filter({ visible: true });

/** The "EN: …" line under an Arabic sidebar field. */
const referenceOf = (page: Page, label: string) =>
  field(page, label).locator("xpath=ancestor::div[@lang='ar'][1]").getByTestId("en-reference");

async function switchTo(page: Page, locale: "en" | "ar") {
  await page.getByTestId(`locale-${locale}`).click();
  await expect(page.frameLocator(FRAME).locator("html")).toHaveAttribute("lang", locale);
}

async function save(page: Page) {
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("save-state")).toHaveText("All changes saved");
}

async function expectFormatted(file: string) {
  const text = readFileSync(file, "utf8");
  const options = (await prettier.resolveConfig(file)) ?? {};
  expect(await prettier.format(text, { ...options, filepath: file })).toBe(text);
}

test(
  "edit a section in English and Arabic, change its variant and save valid files (criterion 1)",
  { tag: "@desktop-only" },
  async ({ page, checkPage }) => {
    const slug = await newSite(page);
    const canvas = await openEditor(page, slug);
    await checkPage();

    // Select the hero on the canvas, then edit it in the sidebar.
    await canvas.locator("h1").first().click();
    await field(page, "Title").fill("Sparkling homes in Dubai");
    await expect(canvas.locator("h1").first()).toHaveText("Sparkling homes in Dubai");
    await page.getByRole("combobox", { name: "Layout", exact: true }).selectOption("centered");
    await expect(page.getByTestId("save-state")).toHaveText("Unsaved changes");

    await switchTo(page, "ar");
    await expect(page.frameLocator(FRAME).locator("html")).toHaveAttribute("dir", "rtl");
    await page.frameLocator(FRAME).locator("h1").first().click();
    // Arabic fields show the English text as a reference line (plan §15.4).
    await expect(referenceOf(page, "Title")).toHaveText("EN: Sparkling homes in Dubai");
    await field(page, "Title").fill("منازل لامعة في دبي");
    await expect(page.frameLocator(FRAME).locator("h1").first()).toHaveText("منازل لامعة في دبي");

    await save(page);
    const { pages } = loadSite(siteDir(slug), { sectionRegistry: editorRegistry });
    const hero = pages
      .find((candidate) => candidate.id === "home")
      ?.puck.content.find((section) => section.type === "Hero");
    expect(hero?.props).toMatchObject({
      variant: "centered",
      title: { en: "Sparkling homes in Dubai", ar: "منازل لامعة في دبي" },
    });
    await expectFormatted(pageFile(slug, "home"));

    // A reload shows what was saved.
    await page.reload();
    const again = page.frameLocator(FRAME);
    await expect(again.locator("h1").first()).toHaveText("Sparkling homes in Dubai");
    await switchTo(page, "ar");
    await expect(page.frameLocator(FRAME).locator("h1").first()).toHaveText("منازل لامعة في دبي");
  },
);

test(
  "switching language quickly never loses an edit (criterion 2)",
  { tag: "@desktop-only" },
  async ({ page }) => {
    const slug = await newSite(page);
    const canvas = await openEditor(page, slug);
    await canvas.locator("h1").first().click();
    await field(page, "Title").fill("English one");
    await switchTo(page, "ar");
    await page.frameLocator(FRAME).locator("h1").first().click();
    await field(page, "Title").fill("عربي واحد");
    for (const locale of ["en", "ar", "en", "ar", "en"] as const) {
      await page.getByTestId(`locale-${locale}`).click();
    }
    await expect(page.frameLocator(FRAME).locator("html")).toHaveAttribute("lang", "en");
    await expect(page.frameLocator(FRAME).locator("h1").first()).toHaveText("English one");
    await save(page);
    const hero = readPage(slug, "home").puck.content.find((section) => section.type === "Hero");
    expect(hero?.props["title"]).toEqual({ en: "English one", ar: "عربي واحد" });
  },
);

test(
  "the checks panel flags missing Arabic, a duplicate slug and a missing SEO description (criterion 3)",
  { tag: "@desktop-only" },
  async ({ page }) => {
    const slug = await newSite(page);
    await openEditor(page, slug);
    await switchTo(page, "ar");
    await page.frameLocator(FRAME).locator("h1").first().click();
    await field(page, "Title").fill("");

    await page.getByRole("button", { name: "Pages", exact: true }).click();
    await page.getByRole("button", { name: "Details of “Contact”" }).click();
    await page.getByLabel("Address (Arabic)").fill("");
    await page.getByLabel("SEO description (English)").fill("");
    await page.getByRole("button", { name: "Apply" }).click();
    // The engine refuses a second home address in Arabic before it reaches the files.
    await expect(page.getByRole("alert")).toHaveText(
      "Another page already uses this address in that language.",
    );
    await page.getByLabel("Address (Arabic)").fill("تواصل");
    await page.getByRole("button", { name: "Apply" }).click();
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: /^Checks/ }).click();
    const checks = page.getByTestId("checks");
    await expect(checks.locator('[data-check="section-text-missing"]')).toContainText(
      "Hidden on the Arabic page",
    );
    await expect(
      checks
        .locator('[data-check="seo-description-missing"]')
        .filter({ hasText: "Contact" })
        .filter({ hasText: "No SEO description in English." }),
    ).toHaveCount(1);
  },
);

test(
  "the Arabic canvas is right-to-left in the site's font at every width (criterion 4)",
  { tag: "@desktop-only" },
  async ({ page }) => {
    const slug = await newSite(page);
    await openEditor(page, slug);
    await switchTo(page, "ar");
    const canvas = page.frameLocator(FRAME);
    await expect(canvas.locator("html")).toHaveAttribute("lang", "ar");
    await expect(canvas.locator("html")).toHaveAttribute("dir", "rtl");
    const font = await canvas.locator("body").evaluate((body) => getComputedStyle(body).fontFamily);
    expect(font).toMatch(/^"Noto Kufi Arabic Variable"/);
    // Phone numbers stay left-to-right inside Arabic sections.
    await expect(canvas.locator('bdi[dir="ltr"]').first()).toBeAttached();

    for (const width of [360, 768, 1280]) {
      await page.getByRole("button", { name: `Switch to ${width} viewport` }).click();
      await expect(page.locator(FRAME)).toHaveJSProperty("offsetWidth", width);
      const frame = await (await page.locator(FRAME).elementHandle())?.contentFrame();
      if (!frame) throw new Error("canvas not found");
      await expectNoHorizontalOverflow(frame);
      if (pinnedBrowser && width !== 768) {
        await expect(canvas.locator("body")).toHaveScreenshot(`canvas-ar-${width}.png`);
      }
    }
  },
);

test(
  "Upgrade section swaps only the chosen instance, after confirmation (criterion 5)",
  { tag: "@desktop-only" },
  async ({ page }) => {
    const slug = await newSite(page);
    // Two copies of the test-only superseded section (test/fixtures/sections.tsx).
    const home = readPage(slug, "home");
    const note = (id: string) => ({
      type: "FixtureNote",
      props: { id, _v: 1, title: { en: `Note ${id}`, ar: `ملاحظة ${id}` } },
    });
    home.puck.content.splice(1, 0, note("a"), note("b"));
    writeFileSync(pageFile(slug, "home"), `${JSON.stringify(home, null, 2)}\n`);

    const canvas = await openEditor(page, slug);
    await canvas.getByText("Note b").click();
    await page.getByRole("button", { name: "Upgrade section" }).click();
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByTestId("upgrade-before").locator('[data-fixture-note="plain"]'),
    ).toHaveText("Note b");
    await expect(
      dialog.getByTestId("upgrade-after").locator('[data-fixture-note="highlight"]'),
    ).toHaveText("Note b");
    // Cancel changes nothing.
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(canvas.locator('[data-fixture-note="highlight"]')).toHaveCount(0);

    await canvas.getByText("Note b").click();
    await page.getByRole("button", { name: "Upgrade section" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Upgrade this section" }).click();
    await expect(page.frameLocator(FRAME).locator('[data-fixture-note="highlight"]')).toHaveText(
      "Note b",
    );
    await expect(page.frameLocator(FRAME).locator('[data-fixture-note="plain"]')).toHaveText(
      "Note a",
    );
    await save(page);
    const types = readPage(slug, "home").puck.content.map((section) => [
      section.props["id"],
      section.type,
    ]);
    expect(types).toContainEqual(["a", "FixtureNote"]);
    expect(types).toContainEqual(["b", "FixtureNoteV2"]);
    const b = readPage(slug, "home").puck.content.find((section) => section.props["id"] === "b");
    expect(b?.props["title"]).toEqual({ en: "Note b", ar: "ملاحظة b" });
  },
);

/** Drags with small mouse steps, as Puck's drag and drop (dnd-kit) needs real pointer moves. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 5, from.y + 5, { steps: 5 });
  await page.mouse.move(to.x, to.y, { steps: 25 });
  await page.waitForTimeout(300);
  await page.mouse.up();
}

const center = async (locator: {
  boundingBox: () => Promise<{ x: number; y: number; width: number; height: number } | null>;
}) => {
  const box = await locator.boundingBox();
  if (!box) throw new Error("not visible");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, top: box.y, left: box.x };
};

test(
  "add a section from the palette and reorder sections by dragging (criterion 1)",
  { tag: "@desktop-only" },
  async ({ page }) => {
    const slug = await newSite(page);
    const canvas = await openEditor(page, slug);
    const types = () => readPage(slug, "home").puck.content.map((section) => section.type);
    expect(types()).toEqual(["Header", "Hero", "ServicesGrid", "FAQ", "CTABand", "Footer"]);
    // "Use template" gave every section a new id.
    const idOf = (type: string) =>
      String(
        readPage(slug, "home").puck.content.find((section) => section.type === type)?.props["id"],
      );
    const section = (type: string) => canvas.locator(`[data-puck-component="${idOf(type)}"]`);

    // Add: drag "About / intro" from the palette onto the FAQ section.
    const faq = section("FAQ");
    const target = await center(faq);
    await drag(page, await center(page.getByTestId("drawer-item:About")), {
      x: target.x,
      y: target.top + 10,
    });
    await expect(canvas.locator("[data-puck-component]")).toHaveCount(7);
    await expect(page.getByTestId("save-state")).toHaveText("Unsaved changes");

    // Reorder in the Outline: drag the call-to-action band above the services grid.
    const layer = (type: string) =>
      page.locator(`[data-puck-layer-tree-id="${idOf(type)}"] > [role="button"]`);
    await page.getByRole("navigation").getByText("Outline", { exact: true }).click();
    const from = await center(layer("CTABand"));
    const to = await center(layer("ServicesGrid"));
    await drag(page, from, { x: to.x, y: to.top + 2 });
    const layerOrder = () =>
      page
        .locator("[data-puck-layer-tree-id]")
        .evaluateAll((items) => items.map((item) => item.getAttribute("data-puck-layer-tree-id")));
    await expect
      .poll(async () => {
        const order = await layerOrder();
        return order.indexOf(idOf("CTABand")) < order.indexOf(idOf("ServicesGrid"));
      })
      .toBe(true);

    await save(page);
    const order = types();
    expect(order).toContain("About");
    expect(order.indexOf("CTABand")).toBeLessThan(order.indexOf("ServicesGrid"));
    expect(order[0]).toBe("Header");
    expect(order.at(-1)).toBe("Footer");
    const { pages } = loadSite(siteDir(slug), { sectionRegistry: editorRegistry });
    const about = pages[0]?.puck.content.find((section) => section.type === "About");
    // A new section stores both languages of its default text.
    expect(about?.props["heading"]).toEqual({
      en: expect.any(String),
      ar: expect.stringMatching(/[؀-ۿ]/),
    });
  },
);

test(
  "unsaved work: leaving asks first, and a reload offers the browser's draft",
  { tag: "@desktop-only" },
  async ({ page }) => {
    const slug = await newSite(page);
    const canvas = await openEditor(page, slug);
    await canvas.locator("h1").first().click();
    await field(page, "Title").fill("Not saved yet");

    // An in-studio link asks before leaving; dismissing keeps the editor open.
    await page.getByRole("button", { name: "Pages", exact: true }).click();
    const asked: string[] = [];
    page.once("dialog", (dialog) => {
      asked.push(dialog.message());
      void dialog.dismiss();
    });
    await page.locator('[data-page="contact"]').getByRole("link", { name: "Open" }).click();
    await expect.poll(() => asked).toEqual(["You have unsaved changes. Leave the editor anyway?"]);
    await expect(page).toHaveURL(`/sites/${slug}/pages/home/edit`);
    await page.keyboard.press("Escape");

    // The draft is kept in this browser (after a short pause) and offered after a reload.
    await page.waitForTimeout(1500);
    await page.reload();
    await page.getByRole("button", { name: "Restore it" }).click();
    await expect(page.frameLocator(FRAME).locator("h1").first()).toHaveText("Not saved yet");
    await expect(page.getByTestId("save-state")).toHaveText("Unsaved changes");
    // Nothing reached the files.
    const hero = readPage(slug, "home").puck.content.find((section) => section.type === "Hero");
    expect(hero?.props["title"]).toMatchObject({ en: "Quality service, close to you" });
  },
);

test(
  "the header can't be deleted or added again, and superseded sections aren't offered",
  { tag: "@desktop-only" },
  async ({ page }) => {
    const slug = await newSite(page);
    const canvas = await openEditor(page, slug);
    const headerId = String(readPage(slug, "home").puck.content[0]?.props["id"]);
    const header = canvas.locator(`[data-puck-component="${headerId}"]`);
    // Locked: Puck marks its drag handle disabled; selecting it still works.
    await expect(header).toHaveAttribute("aria-disabled", "true");
    await header.click({ position: { x: 5, y: 5 }, force: true });
    await page.keyboard.press("Delete");
    await expect(canvas.locator(`[data-puck-component="${headerId}"]`)).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Header", exact: true }).last()).toBeDisabled();
    await expect(page.getByText("Fixture note (v1)")).toHaveCount(0);
    await expect(page.getByTestId("save-state")).toHaveText("All changes saved");
  },
);

test(
  "inline edits on the canvas in both languages survive an immediate switch (criteria 1 and 2)",
  { tag: "@desktop-only" },
  async ({ page }) => {
    const slug = await newSite(page);
    const canvas = await openEditor(page, slug);
    const typeInline = async (frame: FrameLocator, text: string) => {
      await frame.locator("h1").first().click();
      const inline = frame.locator("h1 [contenteditable]").first();
      await inline.click();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type(text);
    };
    await typeInline(canvas, "Typed on the canvas");
    await switchTo(page, "ar"); // straight away: the editor flushes the inline edit first
    await typeInline(page.frameLocator(FRAME), "كُتب على اللوحة");
    await switchTo(page, "en");
    await expect(page.frameLocator(FRAME).locator("h1").first()).toHaveText("Typed on the canvas");
    await save(page);
    const hero = readPage(slug, "home").puck.content.find((section) => section.type === "Hero");
    expect(hero?.props["title"]).toEqual({ en: "Typed on the canvas", ar: "كُتب على اللوحة" });
  },
);

test(
  "a duplicated section keeps its own text in the other language, not the defaults",
  { tag: "@desktop-only" },
  async ({ page }) => {
    const slug = await newSite(page);
    const canvas = await openEditor(page, slug);
    await canvas.locator("h1").first().click();
    await field(page, "Title").fill("Our own title");
    await switchTo(page, "ar");
    await page.frameLocator(FRAME).locator("h1").first().click();
    await field(page, "Title").fill("عنواننا الخاص");
    await switchTo(page, "en");
    await page.frameLocator(FRAME).locator("h1").first().click();
    // Puck's action bar on the selected section, inside the canvas.
    await page.frameLocator(FRAME).locator('button[title="Duplicate"]').click();
    await expect(page.frameLocator(FRAME).locator("h1")).toHaveCount(2);
    await save(page);
    const heroes = readPage(slug, "home").puck.content.filter((section) => section.type === "Hero");
    expect(heroes.map((section) => section.props["title"])).toEqual([
      { en: "Our own title", ar: "عنواننا الخاص" },
      { en: "Our own title", ar: "عنواننا الخاص" },
    ]);
  },
);

test(
  "a draft made on older files can be restored, but saving it is refused",
  { tag: "@desktop-only" },
  async ({ page }) => {
    const slug = await newSite(page);
    const canvas = await openEditor(page, slug);
    await canvas.locator("h1").first().click();
    await field(page, "Title").fill("From the draft");
    await page.waitForTimeout(1500);
    // Someone else changes the files (another tab, a git pull).
    const contact = pageFile(slug, "contact");
    writeFileSync(contact, readFileSync(contact, "utf8").replace("Contact", "Get in touch"));
    const changed = readFileSync(contact, "utf8");

    await page.reload();
    await expect(page.getByRole("status").filter({ hasText: "files have changed" })).toBeVisible();
    await page.getByRole("button", { name: "Restore it" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(/files changed since the editor opened them/)).toBeVisible();
    expect(readFileSync(contact, "utf8")).toBe(changed);
  },
);
