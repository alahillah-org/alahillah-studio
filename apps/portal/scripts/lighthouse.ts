// Lighthouse mobile Accessibility on the portal (P1-14 acceptance criterion 4; research note
// 2026-10-12-P1-14-pwa.md section 3). Run after building with public values, as CI does:
//
//   VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_lighthouse \
//     pnpm --filter @alahillah/portal build && pnpm --filter @alahillah/portal lighthouse
//
// Lighthouse can't sign in, so it scores the sign-in screen in English and in Arabic (the language
// is the one the owner chose, kept in localStorage). The signed-in screens are checked with axe in
// the browser tests (e2e/portal.spec.ts), in both languages at 360 and 1280 px.
// - Served by `vite preview` with the production headers (headers.ts), as Cloudflare serves dist/.
// - Lighthouse 13 with its default mobile settings, in Playwright's Chromium over CDP, in a
//   persistent profile so the chosen language survives (disableStorageReset).
// - Three runs per page, median: accessibility is nearly deterministic.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import lighthouse from "lighthouse";
import { preview } from "vite";

export const MINIMUM_ACCESSIBILITY = 95;
const RUNS = Number(process.env["LIGHTHOUSE_RUNS"] ?? 3);
const PORT = 3230;
const DEBUG_PORT = 9224;
const REPORTS = "lighthouse-report";
const ORIGIN = `http://127.0.0.1:${PORT}`;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

async function main() {
  const server = await preview({ preview: { host: "127.0.0.1", port: PORT, strictPort: true } });
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "lh-")), {
    args: [`--remote-debugging-port=${DEBUG_PORT}`],
  });
  mkdirSync(REPORTS, { recursive: true });
  const rows: { page: string; accessibility: number; failing: string }[] = [];
  try {
    for (const locale of ["en", "ar"] as const) {
      const page = context.pages()[0] ?? (await context.newPage());
      await page.goto(`${ORIGIN}/`);
      await page.evaluate((value) => localStorage.setItem("portal.locale", value), locale);
      // Lighthouse opens its own tab in this profile; check the language took before scoring it.
      await page.reload();
      const lang = await page.evaluate(() => document.documentElement.lang);
      if (lang !== locale) throw new Error(`The sign-in screen opened in ${lang}, not ${locale}`);
      const scores: number[] = [];
      let failing = new Set<string>();
      for (let run = 1; run <= RUNS; run += 1) {
        const result = await lighthouse(`${ORIGIN}/`, {
          port: DEBUG_PORT,
          output: "json",
          logLevel: "error",
          onlyCategories: ["accessibility"],
          disableStorageReset: true,
        });
        if (!result) throw new Error(`Lighthouse returned nothing for ${locale}`);
        const { lhr } = result;
        writeFileSync(join(REPORTS, `sign-in-${locale}-${run}.json`), JSON.stringify(lhr));
        scores.push(Math.round((lhr.categories["accessibility"]?.score ?? 0) * 100));
        failing = new Set(
          Object.values(lhr.audits)
            .filter((audit) => audit.score === 0 && audit.scoreDisplayMode === "binary")
            .map((audit) => audit.id),
        );
      }
      rows.push({
        page: `sign-in (${locale})`,
        accessibility: median(scores),
        failing: [...failing].join(", "),
      });
    }
  } finally {
    await context.close();
    await new Promise<void>((resolve, reject) =>
      server.httpServer.close((error) => (error ? reject(error) : resolve())),
    );
  }

  console.log(
    `\nLighthouse ${RUNS} runs per page, mobile, median (minimum ${MINIMUM_ACCESSIBILITY})`,
  );
  console.table(rows);
  const failures = rows.filter((row) => row.accessibility < MINIMUM_ACCESSIBILITY);
  if (failures.length > 0) {
    console.error(
      `Lighthouse check failed:\n  ${failures.map((row) => `${row.page}: ${row.accessibility}`).join("\n  ")}`,
    );
    process.exit(1);
  }
  console.log("Lighthouse check passed.");
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.stack : String(error));
    process.exit(1);
  });
}
