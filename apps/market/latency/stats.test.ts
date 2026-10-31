import { describe, expect, it } from "vitest";
import { percentile, projectProblems, summarize } from "./stats";

describe("percentile (nearest rank)", () => {
  const hundred = Array.from({ length: 100 }, (_, index) => index + 1);

  it("returns real samples", () => {
    expect(percentile(hundred, 50)).toBe(50);
    expect(percentile(hundred, 95)).toBe(95);
    expect(percentile(hundred, 100)).toBe(100);
  });

  it("does not depend on the order of the samples", () => {
    expect(percentile([300, 100, 200], 50)).toBe(200);
  });

  it("uses the next sample up for a small set (60 samples: p95 is the 57th)", () => {
    const sixty = Array.from({ length: 60 }, (_, index) => index + 1);
    expect(percentile(sixty, 95)).toBe(57);
  });

  it("is null without samples and rejects a percentile outside (0, 100]", () => {
    expect(percentile([], 50)).toBeNull();
    expect(() => percentile([1], 0)).toThrow(RangeError);
    expect(() => percentile([1], 101)).toThrow(RangeError);
  });
});

describe("summarize", () => {
  it("reports n, errors, the cold sample and rounded percentiles", () => {
    expect(summarize([10.04, 20.06, 30], 2, 250.55)).toEqual({
      n: 3,
      errors: 2,
      coldMs: 250.6,
      p50Ms: 20.1,
      p95Ms: 30,
      minMs: 10,
      maxMs: 30,
    });
  });

  it("is empty when every request failed", () => {
    expect(summarize([], 5, null)).toEqual({
      n: 0,
      errors: 5,
      coldMs: null,
      p50Ms: null,
      p95Ms: null,
      minMs: null,
      maxMs: null,
    });
  });
});

describe("projectProblems", () => {
  it("accepts an https project URL and a publishable key", () => {
    expect(projectProblems("https://abc.supabase.co", "sb_publishable_x")).toEqual([]);
  });

  it("refuses secret and legacy service keys", () => {
    expect(projectProblems("https://abc.supabase.co", "sb_secret_x")).toEqual([
      "that is not a publishable key: never paste a secret or service_role key",
    ]);
    expect(projectProblems("https://abc.supabase.co", "eyJhbGci")).toHaveLength(1);
  });

  it("refuses a malformed or plain-http URL", () => {
    expect(projectProblems("abc.supabase.co", "sb_publishable_x")).toEqual([
      "the project URL is not a URL",
    ]);
    expect(projectProblems("http://abc.supabase.co", "sb_publishable_x")).toEqual([
      "the project URL must use https",
    ]);
  });

  it("allows plain http only for a local stack on this machine", () => {
    expect(projectProblems("http://127.0.0.1:55321", "sb_publishable_x")).toEqual([]);
    expect(projectProblems("http://localhost:55321", "sb_publishable_x")).toEqual([]);
  });
});
