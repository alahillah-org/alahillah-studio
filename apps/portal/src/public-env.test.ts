import { describe, expect, it } from "vitest";
import { publicEnvProblems } from "../vite.config";

const URL = "https://mrsjqgslrndoyxflrnkq.supabase.co";

describe("publicEnvProblems (the portal build's secret guard)", () => {
  it("accepts the URL and a publishable key", () => {
    expect(
      publicEnvProblems({
        VITE_SUPABASE_URL: URL,
        VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
      }),
    ).toEqual([]);
  });

  it.each([
    ["a secret key", "sb_secret_x"],
    ["a legacy JWT key (its role name is base64)", "eyJhbGciOiJIUzI1NiJ9.e30.sig"],
    ["anything that is not a publishable key", "sb_temp_x"],
  ])("refuses %s as the key", (_label, key) => {
    expect(
      publicEnvProblems({ VITE_SUPABASE_URL: URL, VITE_SUPABASE_PUBLISHABLE_KEY: key }),
    ).not.toEqual([]);
  });

  it("accepts the api Worker URL from .env.example", () => {
    expect(publicEnvProblems({ VITE_API_URL: "http://127.0.0.1:8787" })).toEqual([]);
  });

  it("refuses any other public variable", () => {
    expect(publicEnvProblems({ VITE_GITHUB_TOKEN: "x" })).toEqual([
      "VITE_GITHUB_TOKEN is not an allowed public variable",
    ]);
  });
});
