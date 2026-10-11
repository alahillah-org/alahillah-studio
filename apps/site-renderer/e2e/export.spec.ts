// The built export itself (acceptance criteria 1 and 5): every published file exists with the right
// lang/dir, SEO links are absolute and reciprocal, and nothing secret or Supabase-related is in
// out/. The same gate (scripts/check-export.ts) runs before every upload (P1-11).
import { fileURLToPath } from "node:url";
import { expect, test } from "@alahillah/config/playwright";
import { siteOrigin } from "../lib/seo.ts";
import { checkExport, expectedFiles } from "../scripts/check-export.ts";
import { snapshot } from "./support.ts";

const OUT = fileURLToPath(new URL("../out", import.meta.url));
const ORIGIN = siteOrigin(snapshot) ?? "";

test("the export holds every page, no secrets and only absolute, reciprocal SEO links", () => {
  const report = checkExport(OUT, {
    required: expectedFiles(snapshot),
    snapshotPath: fileURLToPath(new URL("../fixtures/sample-snapshot.json", import.meta.url)),
    origin: siteOrigin(snapshot),
  });
  expect(report.problems).toEqual([]);
});

test("sitemap.xml lists every page with its languages, robots.txt points to it", async ({
  request,
}) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap.match(/<url>/g)).toHaveLength(20);
  expect(sitemap).toContain(
    `<xhtml:link rel="alternate" hreflang="ar" href="${ORIGIN}/ar/about/" />`,
  );
  expect(sitemap).not.toContain(`${ORIGIN}/ar/offers/`);
  expect(sitemap).not.toContain("/404/");
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Allow: /");
  expect(robots).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
});
