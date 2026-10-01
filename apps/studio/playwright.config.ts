/**
 * Minimal Playwright setup for the P0-01 spike smoke test. P1-01 replaces it
 * with the shared preset in packages/config/playwright/ (same folder and
 * script names: apps/studio/e2e, `pnpm e2e`).
 *
 * Tests run against a production build on their own port, never the dev
 * server: on a cold start Turbopack's hot reload kept reloading the page
 * mid-test (`net::ERR_ABORTED`, "deleted by an HMR update").
 */
import { defineConfig, devices } from "@playwright/test";

const port = 3110;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env["CI"]),
  reporter: "list",
  use: { baseURL, trace: "retain-on-failure" },
  webServer: {
    // Call `next` directly (node_modules/.bin is on PATH): through `pnpm exec`
    // the stop signal never reached `next start`, so the run never exited.
    command: `next build && next start --hostname 127.0.0.1 --port ${port}`,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
    url: baseURL,
    reuseExistingServer: false,
    timeout: 180_000,
  },
  projects: [
    {
      name: "mobile",
      use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 800 } },
      // In a 360 px window Puck hides its preview-width buttons and the fields
      // sidebar (laptop-only editor chrome). Content at 360 px is still
      // covered by the desktop project's 360 px canvas check.
      grepInvert: /@desktop-only/,
    },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } },
    },
  ],
});
