import { defineConfig } from "vitest/config";

// Plain Vitest in Node: every network call goes through an injected fetch or a stub `aws` on PATH.
export default defineConfig({
  test: {
    include: ["*.test.ts"],
    // The CLI tests start real Node and bash processes (dry-run.test.ts about seven); under a full
    // `pnpm verify` the machine is busy with every other package too.
    testTimeout: 120_000,
  },
});
