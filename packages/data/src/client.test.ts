import { afterEach, describe, expect, it, vi } from "vitest";
import { createBrowserClient } from "./client.ts";
import { createServerClient, SERVER_USER_AGENT } from "./server.ts";

// Fake keys in the documented formats (not real credentials).
const URL = "http://127.0.0.1:54321";
const PUBLISHABLE = "sb_publishable_fakefakefakefake";
const SECRET = "sb_secret_fakefakefakefake";

describe("createBrowserClient", () => {
  it("accepts a publishable key", () => {
    expect(createBrowserClient(URL, PUBLISHABLE, { persistSession: false })).toBeDefined();
  });
  it("refuses a secret key, so it can never be shipped to a browser by mistake", () => {
    expect(() => createBrowserClient(URL, SECRET)).toThrow(
      /secret key must never reach browser code/,
    );
  });
  it("refuses legacy JWT keys and unknown values", () => {
    expect(() => createBrowserClient(URL, "eyJhbGciOiJIUzI1NiJ9.e30.x")).toThrow(/publishable key/);
  });
  it("refuses a URL that is not a Supabase project", () => {
    expect(() => createBrowserClient("https://example.com", PUBLISHABLE)).toThrow(/project URL/);
  });
});

describe("createServerClient", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("accepts a secret key and identifies itself as a server", () => {
    expect(createServerClient(URL, SECRET)).toBeDefined();
    expect(SERVER_USER_AGENT).toBe("alahillah-server-client");
  });
  it("refuses a publishable key", () => {
    expect(() => createServerClient(URL, PUBLISHABLE)).toThrow(/secret key/);
  });
  it("refuses to run where a document exists (a browser)", () => {
    vi.stubGlobal("document", {});
    expect(() => createServerClient(URL, SECRET)).toThrow(/server-only/);
  });
});
