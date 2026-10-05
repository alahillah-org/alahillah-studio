import { describe, expect, it } from "vitest";
import {
  appLocaleOf,
  directionOf,
  formatAed,
  formatDate,
  formatNumber,
  intlLocale,
  isLocale,
  pickLocalized,
} from "./index";

const ARABIC_INDIC_DIGITS = /[٠-٩۰-۹]/;

describe("locale basics", () => {
  it("knows the supported locales", () => {
    expect(isLocale("en")).toBe(true);
    expect(isLocale("ar")).toBe(true);
    expect(isLocale("fr")).toBe(false);
  });

  it("maps locales to text direction", () => {
    expect(directionOf("en")).toBe("ltr");
    expect(directionOf("ar")).toBe("rtl");
  });

  it("pins Arabic to Western digits", () => {
    expect(intlLocale("ar")).toBe("ar-AE-u-nu-latn");
  });

  it("maps a pinned Intl tag back to its app locale", () => {
    expect(appLocaleOf(intlLocale("ar"))).toBe("ar");
    expect(appLocaleOf(intlLocale("en"))).toBe("en");
  });

  it("refuses a tag that isn't pinned instead of guessing English", () => {
    expect(() => appLocaleOf("ar" as never)).toThrow(/pinned Intl locale tag/);
  });
});

describe("Arabic formatting uses Western digits", () => {
  it("formats numbers without Arabic-Indic digits", () => {
    const text = formatNumber(1234567.5, "ar");
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
    expect(text).toMatch(/1/);
  });

  it("formats AED amounts with the currency code", () => {
    const text = formatAed(250, "ar");
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
    expect(text).toMatch(/AED|د\.إ/);
    expect(text).toMatch(/250/);
  });

  it("formats dates in the Gregorian calendar with Western digits", () => {
    const text = formatDate(new Date("2026-09-29T08:00:00Z"), "ar");
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
    expect(text).toMatch(/2026/);
  });
});

describe("pickLocalized", () => {
  it("returns the requested language", () => {
    expect(pickLocalized({ en: "Cleaning", ar: "تنظيف" }, "ar")).toBe("تنظيف");
  });

  it("returns null instead of falling back to English", () => {
    expect(pickLocalized({ en: "Cleaning", ar: "  " }, "ar")).toBeNull();
    expect(pickLocalized({ en: "Cleaning" }, "ar")).toBeNull();
    expect(pickLocalized(undefined, "en")).toBeNull();
  });
});
