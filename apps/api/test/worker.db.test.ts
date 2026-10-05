// The real Worker bundle in workerd (wrangler's createTestHarness), against the local Supabase
// stack: what scripts/ci/smoke-api.sh checks after a deploy, plus the answers that need no
// Turnstile call (no third-party network in tests). Needs `pnpm db:start`.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createTestHarness } from "wrangler";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../../", import.meta.url));

function localStack(): { API_URL: string; SECRET_KEY: string } {
  const output = execFileSync(
    "pnpm",
    ["exec", "supabase", "status", "-o", "json", "--agent", "no"],
    {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    },
  );
  const status = JSON.parse(output.slice(output.indexOf("{"))) as Record<
    string,
    string | undefined
  >;
  const { API_URL, SECRET_KEY } = status;
  if (!API_URL || !SECRET_KEY || !/^http:\/\/(127\.0\.0\.1|localhost):/.test(API_URL)) {
    throw new Error("the local stack must be running (pnpm db:start)");
  }
  return { API_URL, SECRET_KEY };
}

const stack = localStack();
const server = createTestHarness({
  root: fileURLToPath(new URL("..", import.meta.url)),
  workers: [
    {
      configPath: "./wrangler.jsonc",
      env: "dev",
      // A laptop's settings (.dev.vars.example), with the local stack's values.
      vars: {
        API_ENV: "local",
        SUPABASE_URL: stack.API_URL,
        SUPABASE_SECRET_KEY: stack.SECRET_KEY,
        DEMO_HOST_SUFFIX: "localhost",
        TURNSTILE_TEST_MODE: "true",
      },
    },
  ],
});
let base: URL;

beforeAll(async () => {
  ({ url: base } = await server.listen());
});

afterAll(async () => {
  await server.close();
});

describe("the deployed bundle in workerd", () => {
  it("answers /health with the API's security headers", async () => {
    const res = await fetch(new URL("/health", base));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("refuses an unknown origin's preflight and POST, without CORS headers", async () => {
    const preflight = await fetch(new URL("/v1/forms/enquiry", base), {
      method: "OPTIONS",
      headers: {
        Origin: "https://smoke-test.example.test",
        "Access-Control-Request-Method": "POST",
      },
    });
    expect(preflight.status).toBe(403);
    expect(preflight.headers.get("Access-Control-Allow-Origin")).toBeNull();

    const post = await fetch(new URL("/v1/forms/enquiry", base), {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://smoke-test.example.test" },
      body: "{}",
    });
    expect(post.status).toBe(403);
    await expect(post.json()).resolves.toMatchObject({ error: { code: "origin_not_allowed" } });
  });

  it("answers a JSON 404 elsewhere", async () => {
    const res = await fetch(new URL("/v1/translate", base), { method: "POST" });
    expect(res.status).toBe(404);
    await expect(res.json()).resolves.toMatchObject({ error: { code: "not_found" } });
  });
});
