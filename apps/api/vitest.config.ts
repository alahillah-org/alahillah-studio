import { defineConfig } from "vitest/config";

// Plain Vitest in Node. The app, the forms pipeline and the cron logic take their dependencies
// (fetch, clock, database, limiters, logger) as arguments, so they need no Workers runtime (the
// Cloudflare Vitest plugin does not support Vitest 5 yet; docs/research/2026-10-05-P1-05-api-worker.md
// section 2). Database tests (*.db.test.ts) need the local Supabase stack: vitest.db.config.ts.
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    exclude: ["**/*.db.test.ts", "node_modules/**"],
  },
});
