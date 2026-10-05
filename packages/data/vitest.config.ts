import { defineConfig } from "vitest/config";

// Unit tests and the bundling guard. Database tests (*.db.test.ts) need the local Supabase stack
// and run with `pnpm --filter @alahillah/data test:db` (vitest.db.config.ts, db-tests workflow).
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
    exclude: ["**/*.db.test.ts", "node_modules/**"],
  },
});
