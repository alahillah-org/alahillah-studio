import { describe, expect, it } from "vitest";
import { formatMoneyHalalas, halalasToDecimal } from "./index.ts";

const RLM = String.fromCharCode(0x200f);
const NBSP = String.fromCharCode(0x00a0);
const LRM = String.fromCharCode(0x200e);
const ARABIC_INDIC_DIGITS = /[٠-٩۰-۹]/;

describe("formatMoneyHalalas", () => {
  it("formats 4550 halalas as SAR 45.50 in English (AC 2)", () => {
    expect(formatMoneyHalalas(4550, "en", "market-sa")).toBe(`SAR${NBSP}45.50`);
  });

  it("formats 4550 halalas as 45.50 ر.س. in Arabic with Latin digits (AC 2)", () => {
    const text = formatMoneyHalalas(4550, "ar", "market-sa");
    expect(text).toBe(`${RLM}45.50${NBSP}ر.س.${RLM}`);
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
  });

  it("defaults to the market-sa profile", () => {
    expect(formatMoneyHalalas(4550, "en")).toBe(formatMoneyHalalas(4550, "en", "market-sa"));
    expect(formatMoneyHalalas(4550, "ar")).toBe(formatMoneyHalalas(4550, "ar", "market-sa"));
  });

  it("always shows two decimals", () => {
    expect(formatMoneyHalalas(4500, "en")).toBe(`SAR${NBSP}45.00`);
    expect(formatMoneyHalalas(5, "en")).toBe(`SAR${NBSP}0.05`);
    expect(formatMoneyHalalas(0, "en")).toBe(`SAR${NBSP}0.00`);
    expect(formatMoneyHalalas(4500, "ar")).toBe(`${RLM}45.00${NBSP}ر.س.${RLM}`);
  });

  it("groups thousands with Latin digits", () => {
    expect(formatMoneyHalalas(123456789, "en")).toBe(`SAR${NBSP}1,234,567.89`);
    expect(formatMoneyHalalas(123456789, "ar")).not.toMatch(ARABIC_INDIC_DIGITS);
  });

  it("formats negative amounts (refunds, discounts)", () => {
    expect(formatMoneyHalalas(-4550, "en")).toBe(`-SAR${NBSP}45.50`);
    // CLDR puts an LRM before the minus so it stays attached to the number in RTL text.
    expect(formatMoneyHalalas(-4550, "ar")).toBe(`${RLM}${LRM}-45.50${NBSP}ر.س.${RLM}`);
  });

  it("refuses amounts that aren't whole, safe halalas", () => {
    for (const bad of [45.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => formatMoneyHalalas(bad, "en")).toThrow(RangeError);
    }
  });
});

describe("halalasToDecimal", () => {
  it("converts exactly, without float rounding", () => {
    expect(halalasToDecimal(4550)).toBe("45.50");
    expect(halalasToDecimal(7)).toBe("0.07");
    expect(halalasToDecimal(-5)).toBe("-0.05");
    expect(halalasToDecimal(0)).toBe("0.00");
    // 2^53 - 1 halalas: a float division would round the last digit.
    expect(halalasToDecimal(Number.MAX_SAFE_INTEGER)).toBe("90071992547409.91");
  });
});
