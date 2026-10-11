// The development deployment exactly as configured in wrangler.jsonc (env.dev).
import { fileURLToPath } from "node:url";
import { createTestHarness } from "wrangler";
import { afterAll, beforeAll, expect, it } from "vitest";
import { hashPassword } from "../src/demo";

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
  const passwordHash = await hashPassword("pw", 10_000);
  await env.ROUTES.put(
    "host:locked.test",
    JSON.stringify({ slug: "a", release: "r1", mode: "demo", passwordHash }),
  );
});

afterAll(() => server.close());

// Security review L3: the dev account holds only demos and spikes (ADR-0012), so a pointer
// that claims "live" must still never make a dev page indexable.
it.each(["/en/", "/en/missing/", "/"])("never lets search engines index %s", async (path) => {
  const res = await server.fetch(`http://dev.test${path}`, { redirect: "manual" });
  expect(res.status).toBeLessThan(500);
  expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
});

// P1-12 code review: the dev deployment serves only the preview domain, so HTTPS is pinned for a
// day on every response there, whatever mode a pointer claims (unknown hosts included).
it.each(["dev.test", "nobody.test"])("pins HTTPS for a day only on %s", async (host) => {
  const res = await server.fetch(`http://${host}/en/`, { redirect: "manual" });
  expect(res.headers.get("Strict-Transport-Security")).toBe("max-age=86400");
});

// P0-04: this harness has no DEMO_COOKIE_SECRET (a person sets it in the dashboard). Without it a
// password-protected demo must refuse everyone, never fall back to serving the site.
it("refuses a password-protected demo when the cookie secret is missing", async () => {
  const res = await server.fetch("http://locked.test/en/", { redirect: "manual" });
  expect(res.status).toBe(503);
  expect(await res.text()).not.toContain("A HOME");
});
