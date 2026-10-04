// Site renderer e2e (docs/testing.md): the sample snapshot is built like a release and served as
// static files, as the router would serve them.
import { defineE2EConfig, staticServerCommand } from "@alahillah/config/playwright";

const port = 3210;
const origin = `http://127.0.0.1:${port}`;

export default defineE2EConfig({
  baseURL: origin,
  webServer: {
    command: `pnpm run build:sample && ${staticServerCommand("out", port)}`,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
    // The export has no "/" (the router redirects it to a locale).
    url: `${origin}/en/`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
