import { defineConfig } from "vitest/config";

// Plain Vitest in Node. The cron logic is pure (injected fetch, clock and logger), so it needs no
// Workers runtime (the Cloudflare Vitest plugin does not support Vitest 5 yet; see
// docs/research/2026-10-01-P0-05-owner-change-loop.md section 1).
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
  },
});
