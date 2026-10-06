import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The studio's server checks against the running local stack (`pnpm db:start`). One file at a
// time: they share the local database.
export default defineConfig({
  resolve: {
    alias: { "server-only": fileURLToPath(new URL("test/server-only-stub.ts", import.meta.url)) },
  },
  test: {
    include: ["test/**/*.db.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
