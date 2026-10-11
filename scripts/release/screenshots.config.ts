// The release screenshot check (P1-11): demos capture each page in EN and AR at 360 and 1280 px;
// publish compares its build with the latest demo's shots. A difference is a warning with an HTML
// report for a person to look at, never a failed publish (the workflow turns the exit code into
// a ::warning::). Runs on a hosted runner with `playwright install --with-deps chromium`, not in
// the pinned e2e image: the shots are compared only with shots from the same kind of runner.
//
//   SHOTS_SITE_DIR=<out dir> SHOTS_MODE=capture SHOTS_DIR=<dir> pnpm --filter @alahillah/release screenshots
//   SHOTS_SITE_DIR=<out dir> SHOTS_MODE=compare SHOTS_DIR=<baseline> pnpm --filter @alahillah/release screenshots
import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { staticServerCommand } from "@alahillah/config/playwright";

const port = 3290;
const siteDir = resolve(process.env.SHOTS_SITE_DIR ?? "out");
const shotsDir = resolve(process.env.SHOTS_DIR ?? "shots");

export default defineConfig({
  testDir: ".",
  testMatch: "screenshots.spec.ts",
  outputDir: resolve(process.env.SHOTS_RESULTS ?? "screenshot-results"),
  fullyParallel: true,
  workers: 2,
  retries: 0,
  reporter: [
    ["list"],
    [
      "html",
      { outputFolder: resolve(process.env.SHOTS_REPORT ?? "screenshot-report"), open: "never" },
    ],
    [
      "json",
      { outputFile: resolve(process.env.SHOTS_RESULTS ?? "screenshot-results", "results.json") },
    ],
  ],
  // Compare mode reads the demo's shots by name; nothing is ever written there.
  snapshotPathTemplate: `${shotsDir}/{arg}{ext}`,
  updateSnapshots: "none",
  expect: { toMatchSnapshot: { maxDiffPixelRatio: Number(process.env.SHOTS_THRESHOLD ?? "0.02") } },
  use: { ...devices["Desktop Chrome"], baseURL: `http://127.0.0.1:${port}` },
  webServer: {
    command: staticServerCommand(siteDir, port),
    url: `http://127.0.0.1:${port}/robots.txt`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
