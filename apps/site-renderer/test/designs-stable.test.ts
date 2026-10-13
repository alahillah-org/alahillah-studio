// Delivered designs stay frozen (CLAUDE.md rule 2): a change to section code (or to the labels
// sections show) must not change how a stored design renders. designs-stable.hashes.json records,
// per design, a hash of its files and a hash of what they load and render to; the render hashes
// were recorded with the code before P1-17 (`main` at 6d8e5c6), and re-recorded in P1-19 when the
// optional theme tokens changed section class names (py-14 → py-[var(--section-py,3.5rem)] and
// similar) with identical computed styles: the pinned-browser page screenshots stayed unchanged.
//
// Only designs whose files are unchanged are compared, so saving a site in the studio or adding a
// new one never fails this test; a section or label change that alters a recorded render does.
// After a deliberate, reviewed change (a new design to pin, or wording meant to change on rebuild):
// `UPDATE_DESIGN_HASHES=1 pnpm --filter @alahillah/site-renderer exec vitest run test/designs-stable.test.ts`.
import { canonicalJson, type PageFile } from "@alahillah/engine";
import { loadSite, loadTemplate } from "@alahillah/engine/node";
import { LOCALES } from "@alahillah/i18n";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { localize, renderSection, sampleContext, sectionRegistry } from "@alahillah/sections";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const HASHES = path.join(import.meta.dirname, "designs-stable.hashes.json");

const folders = (kind: "sites" | "templates") =>
  readdirSync(path.join(ROOT, kind), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `${kind}/${entry.name}`)
    .sort();
const designs = [...folders("sites"), ...folders("templates")];

/** The design's own files, byte for byte (site.json or template.json, pages, catalog seed). */
function filesHash(design: string): string {
  const dir = path.join(ROOT, design);
  const hash = createHash("sha256");
  const files = [
    ...readdirSync(dir).filter((name) => name.endsWith(".json")),
    ...readdirSync(path.join(dir, "pages")).map((name) => `pages/${name}`),
  ].sort();
  for (const file of files) hash.update(`${file}\0`).update(readFileSync(path.join(dir, file)));
  return hash.digest("hex");
}

/** The loaded pages (upgraded and validated) and every page's HTML in both languages. */
function fingerprint(design: string): string {
  const dir = path.join(ROOT, design);
  const pages: PageFile[] = design.startsWith("sites/")
    ? loadSite(dir, { sectionRegistry }).pages
    : loadTemplate(dir, { sectionRegistry }).pages;
  const hash = createHash("sha256");
  for (const page of pages) {
    hash.update(canonicalJson(page));
    for (const locale of LOCALES) {
      const ctx = sampleContext(locale, "/placeholders");
      for (const section of page.puck.content) {
        const localized = localize(section, locale);
        hash.update(localized ? renderToStaticMarkup(renderSection(localized, ctx)) : "(hidden)");
      }
    }
  }
  return hash.digest("hex");
}

const RENDER_TIMEOUT_MS = 60_000;

type Recorded = Record<string, { files: string; render: string }>;
const recorded = JSON.parse(readFileSync(HASHES, "utf8")) as Recorded;
/** Recorded designs whose files haven't changed since: their render must not change either. */
const unchanged = Object.keys(recorded).filter(
  (design) => designs.includes(design) && filesHash(design) === recorded[design]?.files,
);

describe("stored designs render the same (P1-17 acceptance criterion 3)", () => {
  if (process.env["UPDATE_DESIGN_HASHES"] === "1") {
    it("records the hashes", { timeout: RENDER_TIMEOUT_MS * 4 }, () => {
      const next = Object.fromEntries(
        designs.map((design) => [
          design,
          { files: filesHash(design), render: fingerprint(design) },
        ]),
      );
      writeFileSync(HASHES, `${JSON.stringify(next, null, 2)}\n`);
    });
    return;
  }

  it("still has unchanged designs to compare", () => {
    expect(unchanged.length).toBeGreaterThan(0);
  });

  // Rendering a whole site in both languages takes seconds when every package tests at once.
  it.each(unchanged)(
    "%s renders byte-identically",
    (design) => {
      expect(fingerprint(design)).toBe(recorded[design]?.render);
    },
    RENDER_TIMEOUT_MS,
  );
});
