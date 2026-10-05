import { describe, expect, it } from "vitest";
import { REQUEST_REFERENCE_CODES, requestReference } from "./reference.ts";
import { REQUEST_TYPES } from "./schemas.ts";

describe("requestReference", () => {
  it("gives the type's code and at least four digits, without grouping", () => {
    expect(requestReference({ type: "quote", number: 42, isTest: false })).toBe("QT-0042");
    expect(requestReference({ type: "enquiry", number: 7, isTest: false })).toBe("EQ-0007");
    expect(requestReference({ type: "enquiry", number: 12345, isTest: false })).toBe("EQ-12345");
  });

  it("marks a test submission, which has its own numbers", () => {
    expect(requestReference({ type: "quote", number: 3, isTest: true })).toBe("TEST-QT-0003");
  });

  it("has a distinct code for every request type", () => {
    const codes = REQUEST_TYPES.map((type) => REQUEST_REFERENCE_CODES[type]);
    expect(new Set(codes).size).toBe(REQUEST_TYPES.length);
    for (const code of codes) expect(code).toMatch(/^[A-Z]{2}$/);
  });

  it.each([0, -1, 1.5, Number.NaN])("refuses %s as a number", (number) => {
    expect(() => requestReference({ type: "quote", number, isTest: false })).toThrow(
      /whole number/,
    );
  });
});
