import { defineConfig } from "vitest/config";

// Unit tests only; playwright/self-test/*.spec.ts belong to Playwright (`pnpm e2e`).
export default defineConfig({
  test: {
    include: ["**/*.test.{js,ts}"],
    exclude: ["node_modules/**", "playwright-report/**", "test-results/**"],
  },
});
