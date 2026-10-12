// Studio e2e (docs/testing.md). Tests run against a production build on its own port, never the
// dev server: on a cold start Turbopack's hot reload kept reloading the page mid-test (P0-01).
import { cpSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { defineE2EConfig } from "@alahillah/config/playwright";
import { publicEnv } from "../../scripts/local-supabase.mjs";

const port = 3110;
const origin = `http://127.0.0.1:${port}`;

// The studio shell needs the local Supabase stack (P1-07). Without it, only the specs that need it
// are skipped (they read E2E_SUPABASE); CI sets E2E_REQUIRE_SUPABASE so a missing stack fails.
let supabaseEnv: Record<string, string> = {};
try {
  supabaseEnv = publicEnv();
  process.env["E2E_SUPABASE"] = "1";
} catch (error) {
  if (process.env["E2E_REQUIRE_SUPABASE"]) throw error;
  console.warn(
    `Studio shell e2e skipped: ${error instanceof Error ? error.message : String(error)}`,
  );
}

// A scratch design root with the fixture template and the repository's templates (P1-15): tests
// create sites and templates there, never in the repository (lib/server/paths.ts
// STUDIO_REPO_ROOT). Workers load this file again and inherit the main process's variable, so they
// all see the root the web server uses.
function scratchRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), "studio-e2e-"));
  for (const source of [
    path.join(import.meta.dirname, "test", "fixtures", "templates"),
    path.join(import.meta.dirname, "..", "..", "templates"),
  ]) {
    cpSync(source, path.join(root, "templates"), {
      recursive: true,
      filter: (file) => !file.endsWith("README.md"),
    });
  }
  mkdirSync(path.join(root, "sites"));
  return root;
}
const designRoot = process.env["E2E_STUDIO_ROOT"] ?? scratchRoot();
process.env["E2E_STUDIO_ROOT"] = designRoot;

const config = defineE2EConfig({
  baseURL: origin,
  webServer: {
    // Call `next` directly (node_modules/.bin is on PATH): through `pnpm exec` the stop signal
    // never reached `next start`, so the run never exited.
    command: `next build && next start --hostname 127.0.0.1 --port ${port}`,
    // The test-only fixture sections for "Upgrade section" (test/fixtures/sections.tsx).
    env: { ...supabaseEnv, STUDIO_REPO_ROOT: designRoot, NEXT_PUBLIC_STUDIO_E2E_FIXTURES: "1" },
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
    url: origin,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});

// The studio interface stays in English (plan §15.4), so the Arabic projects run only the UI kit
// gallery and the section gallery, which have real Arabic pages (/dev/ui/ar, /gallery/ar).
export default {
  ...config,
  projects: (config.projects ?? []).map((project) =>
    project.name?.startsWith("ar-")
      ? { ...project, testMatch: /(dev-ui|section-gallery)\.spec\.ts$/ }
      : project,
  ),
};
