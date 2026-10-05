import { defineConfig } from "vitest/config";

// Repository tests against the running local stack (`pnpm db:start`, untouched seed). One file
// at a time: they share the local database.
export default defineConfig({
  test: {
    include: ["test/**/*.db.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
