// Router e2e (docs/testing.md): the site renderer's sample export, served by the real router
// Worker with its production headers, so the browser enforces the router's CSP (P1-12
// acceptance criterion 2). Third parties are faked; CSP is checked before a request is sent, so
// a blocked origin still shows up as a violation.
import { defineE2EConfig } from "@alahillah/config/playwright";

const port = 3310;
const origin = `http://127.0.0.1:${port}`;

export default defineE2EConfig({
  baseURL: origin,
  webServer: {
    command: `pnpm --filter @alahillah/site-renderer run build:sample && node e2e/serve-release.ts ../site-renderer/out ${port}`,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
    url: `${origin}/en/`,
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
