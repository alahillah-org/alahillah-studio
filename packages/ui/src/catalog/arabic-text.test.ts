import { describe, expect, it } from "vitest";
import { lacksArabicLetters } from "./arabic-text.ts";

describe("lacksArabicLetters", () => {
  it.each(["Carpet cleaning", "Tanzeef sajjad", "123", "AED 50"])("warns about %j", (text) => {
    expect(lacksArabicLetters(text)).toBe(true);
  });

  it.each(["تنظيف السجاد", "تنظيف Pro", "خدمة 24/7", "ﻼ"])("accepts %j", (text) => {
    expect(lacksArabicLetters(text)).toBe(false);
  });

  it("says nothing about an empty field (missing Arabic has its own message)", () => {
    expect(lacksArabicLetters("")).toBe(false);
    expect(lacksArabicLetters("   ")).toBe(false);
    expect(lacksArabicLetters(undefined)).toBe(false);
  });
});
