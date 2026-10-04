// Studio e2e (docs/testing.md). Tests run against a production build on its own port, never the
// dev server: on a cold start Turbopack's hot reload kept reloading the page mid-test (P0-01).
import { defineE2EConfig } from "@alahillah/config/playwright";

const port = 3110;
const origin = `http://127.0.0.1:${port}`;

export default defineE2EConfig({
  baseURL: origin,
  // The studio interface stays in English (plan §15.4). Its Arabic canvas is covered by
  // e2e/puck-rtl.spec.ts, which switches the canvas language itself.
  locales: ["en"],
  webServer: {
    // Call `next` directly (node_modules/.bin is on PATH): through `pnpm exec` the stop signal
    // never reached `next start`, so the run never exited.
    command: `next build && next start --hostname 127.0.0.1 --port ${port}`,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
    url: origin,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
