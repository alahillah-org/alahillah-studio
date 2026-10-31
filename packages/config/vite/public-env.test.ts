import { describe, expect, it } from "vitest";
import { assertPublicEnv, publicEnvProblems } from "./public-env.ts";

const ALLOWED = new Set(["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"]);

describe("publicEnvProblems", () => {
  it("accepts a public URL and a publishable key", () => {
    expect(
      publicEnvProblems(
        {
          VITE_SUPABASE_URL: "https://example.supabase.co",
          VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_abc",
        },
        ALLOWED,
      ),
    ).toEqual([]);
  });

  it("refuses a variable the app does not allow", () => {
    expect(publicEnvProblems({ VITE_API_TOKEN: "x" }, ALLOWED)).toEqual([
      "VITE_API_TOKEN is not an allowed public variable",
    ]);
  });

  it("refuses a secret key in the publishable-key variable", () => {
    expect(publicEnvProblems({ VITE_SUPABASE_PUBLISHABLE_KEY: "sb_secret_abc" }, ALLOWED)).toEqual([
      "VITE_SUPABASE_PUBLISHABLE_KEY looks secret",
      "VITE_SUPABASE_PUBLISHABLE_KEY is not a publishable key",
    ]);
  });

  it("refuses a legacy JWT key", () => {
    expect(publicEnvProblems({ VITE_SUPABASE_PUBLISHABLE_KEY: "eyJhbGci" }, ALLOWED)).toContain(
      "VITE_SUPABASE_PUBLISHABLE_KEY looks secret",
    );
  });
});

describe("assertPublicEnv", () => {
  it("names the app and every problem", () => {
    expect(() => assertPublicEnv("apps/market", { VITE_X: "1", VITE_Y: "2" }, ALLOWED)).toThrow(
      "Refusing to build apps/market: VITE_X is not an allowed public variable; VITE_Y is not an allowed public variable.",
    );
  });
});
