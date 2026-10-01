import { defineConfig } from "vitest/config";

// Plain Vitest in Node. Integration tests run the real Worker in workerd through wrangler's
// createTestHarness (the Cloudflare Vitest plugin does not support Vitest 5 yet; see
// docs/research/2026-10-01-P0-03-static-release-pipeline.md section 3).
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts", "scripts/**/*.test.ts"],
    hookTimeout: 60_000,
    testTimeout: 20_000,
  },
});
