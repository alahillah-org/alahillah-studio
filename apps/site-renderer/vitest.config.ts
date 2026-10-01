import { defineConfig } from "vitest/config";

// Unit tests for the snapshot logic and the export check. The build itself is checked by
// scripts/check-export.ts in the release workflow.
export default defineConfig({
  test: {
    include: ["**/*.test.ts"],
    exclude: ["node_modules/**", ".next/**", "out/**"],
  },
});
