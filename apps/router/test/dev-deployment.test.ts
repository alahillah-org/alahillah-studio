// The development deployment exactly as configured in wrangler.jsonc (env.dev).
import { fileURLToPath } from "node:url";
import { createTestHarness } from "wrangler";
import { afterAll, beforeAll, expect, it } from "vitest";

type TestEnv = {
  ROUTES: { put(key: string, value: string): Promise<void> };
  SITES: { put(key: string, value: string): Promise<unknown> };
};

const server = createTestHarness({
  root: fileURLToPath(new URL("..", import.meta.url)),
  workers: [{ configPath: "./wrangler.jsonc", env: "dev" }],
});

beforeAll(async () => {
  await server.listen();
  const env = await server.getWorker<TestEnv>().getEnv();
  await env.ROUTES.put("host:dev.test", JSON.stringify({ slug: "a", release: "r1", mode: "live" }));
  await env.SITES.put("sites/a/r1/en/index.html", "A HOME");
});

afterAll(() => server.close());

// Security review L3: the dev account holds only demos and spikes (ADR-0012), so a pointer
// that claims "live" must still never make a dev page indexable.
it.each(["/en/", "/en/missing/", "/"])("never lets search engines index %s", async (path) => {
  const res = await server.fetch(`http://dev.test${path}`, { redirect: "manual" });
  expect(res.status).toBeLessThan(500);
  expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
});
