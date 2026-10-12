// Portal e2e (docs/testing.md), English and Arabic at 360 and 1280 px, against the local Supabase
// stack, each served by `vite preview` with the production CSP (headers.ts):
//   * the portal itself (P1-14), its production build on 3121: sign-in, requests, catalog, PWA;
//   * the catalog editors through the test-only harness (P1-08, vite.harness.config.ts) on 3120.
import { defineE2EConfig } from "@alahillah/config/playwright";
import { localStack } from "../../scripts/local-supabase.mjs";

const port = 3120;
const origin = `http://127.0.0.1:${port}`;
// e2e/portal.spec.ts and pwa.spec.ts open this origin.
const portalPort = 3121;

// Without the local stack the specs are skipped (they read E2E_SUPABASE); CI sets
// E2E_REQUIRE_SUPABASE so a missing stack fails instead. Only the public URL and publishable key
// reach the harness build; vite.config.ts refuses anything else.
let supabaseEnv: Record<string, string> = {};
try {
  const { url, publishableKey } = localStack();
  supabaseEnv = { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey };
  process.env["E2E_SUPABASE"] = "1";
} catch (error) {
  if (process.env["E2E_REQUIRE_SUPABASE"]) throw error;
  console.warn(`Portal e2e skipped: ${error instanceof Error ? error.message : String(error)}`);
}

export default defineE2EConfig({
  baseURL: origin,
  webServer: [
    {
      // `vite` directly (node_modules/.bin is on PATH) so the stop signal reaches the server.
      command: `vite build --config vite.harness.config.ts && vite preview --config vite.harness.config.ts --host 127.0.0.1 --port ${port} --strictPort`,
      env: supabaseEnv,
      url: `${origin}/harness.html`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `vite build && vite preview --host 127.0.0.1 --port ${portalPort} --strictPort`,
      env: supabaseEnv,
      url: `http://127.0.0.1:${portalPort}/`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
