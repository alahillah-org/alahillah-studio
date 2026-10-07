import { defineConfig } from "vitest/config";

// Unit tests only; e2e/*.spec.ts belong to Playwright (`pnpm e2e`).
export default defineConfig({
  test: {
    include: ["**/*.test.ts", "**/*.test.tsx"],
    // e2e/ is Playwright's; *.db.test.ts need the local stack (pnpm db:test:studio).
    exclude: ["node_modules/**", ".next/**", "e2e/**", "**/*.db.test.ts"],
  },
});
