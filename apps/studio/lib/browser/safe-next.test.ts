import { describe, expect, it } from "vitest";
import { safeNext } from "./supabase.ts";

const origin = "http://127.0.0.1:3100";

describe("safeNext (security review L1)", () => {
  it("keeps studio paths", () => {
    expect(safeNext("/sites/bright-clean/settings?x=1#top", origin)).toBe(
      "/sites/bright-clean/settings?x=1#top",
    );
    expect(safeNext(null, origin)).toBe("/");
  });

  it.each([
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r\\evil.example",
    "https://evil.example/",
    "javascript:alert(1)",
  ])("refuses %j", (next) => {
    expect(safeNext(next, origin)).toBe("/");
  });
});
