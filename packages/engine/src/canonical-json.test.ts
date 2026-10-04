import { describe, expect, it } from "vitest";
import { canonicalJson, canonicalize } from "./canonical-json.ts";

describe("canonicalJson", () => {
  it("gives the same bytes whatever the input key order, at every depth", () => {
    const a = { b: 1, a: { d: [{ y: 1, x: 2 }], c: "é" } };
    const b = { a: { c: "é", d: [{ x: 2, y: 1 }] }, b: 1 };
    expect(canonicalJson(a)).toBe(canonicalJson(b));
    expect(canonicalJson(a)).toBe(
      '{\n  "a": {\n    "c": "é",\n    "d": [\n      {\n        "x": 2,\n        "y": 1\n      }\n    ]\n  },\n  "b": 1\n}\n',
    );
  });

  it("keeps array order (page and section order are meaningful)", () => {
    expect(canonicalize([3, 1, 2])).toEqual([3, 1, 2]);
  });

  it("drops undefined properties and refuses values JSON cannot hold", () => {
    expect(canonicalize({ a: undefined, b: null })).toEqual({ b: null });
    expect(() => canonicalize({ n: Number.NaN })).toThrow("Cannot serialize the number NaN");
    expect(() => canonicalize({ f: () => 1 })).toThrow("type function");
  });
});
