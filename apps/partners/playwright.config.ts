// Partners e2e (docs/testing.md): the placeholder in English and Arabic at 360 and 1280 px, served
// by `vite preview` from the production build. No Supabase: the placeholder reads no data.
import { defineE2EConfig } from "@alahillah/config/playwright";

const port = 3510;
const origin = `http://127.0.0.1:${port}`;

export default defineE2EConfig({
  baseURL: origin,
  webServer: {
    // `vite` directly (node_modules/.bin is on PATH) so the stop signal reaches the server.
    command: `vite build && vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    url: `${origin}/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
