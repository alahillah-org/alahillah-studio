/**
 * Locale profiles (ADR-0025, M1-02). The `studio-ae` strings below are exact: they lock the studio's
 * output so adding `market-sa` can never change it (values captured from the pre-M1-02 code). Arabic
 * output carries U+200F (RLM) marks; currency codes are separated by U+00A0 (no-break space).
 */
import { describe, expect, it } from "vitest";
import {
  appLocaleOf,
  currencyOf,
  DEFAULT_LOCALE_PROFILE,
  formatAed,
  formatDate,
  formatNumber,
  intlLocale,
  isLocaleProfile,
  LOCALE_PROFILES,
  LOCALES,
  timeZoneOf,
} from "./index";

const RLM = String.fromCharCode(0x200f);
const NBSP = String.fromCharCode(0x00a0);
const ARABIC_INDIC_DIGITS = /[٠-٩۰-۹]/;
const HIJRI_MONTHS = /محرم|صفر|ربيع|جمادى|رجب|شعبان|رمضان|شوال|ذو القعدة|ذو الحجة|هـ/;
const SLOT = new Date("2026-11-01T13:00:00Z");

describe("profiles", () => {
  it("defaults to the studio profile", () => {
    expect(DEFAULT_LOCALE_PROFILE).toBe("studio-ae");
    expect(LOCALE_PROFILES).toEqual(["studio-ae", "market-sa"]);
  });

  it("recognises profile names", () => {
    expect(isLocaleProfile("market-sa")).toBe(true);
    expect(isLocaleProfile("studio-ae")).toBe(true);
    expect(isLocaleProfile("market")).toBe(false);
    expect(isLocaleProfile("ar")).toBe(false);
  });

  it("pins each profile's tags, currency and time zone", () => {
    expect(intlLocale("en", "studio-ae")).toBe("en-AE");
    expect(intlLocale("ar", "studio-ae")).toBe("ar-AE-u-nu-latn");
    expect(intlLocale("en", "market-sa")).toBe("en-001");
    expect(intlLocale("ar", "market-sa")).toBe("ar-SA-u-nu-latn-ca-gregory");
    expect(currencyOf("studio-ae")).toBe("AED");
    expect(currencyOf("market-sa")).toBe("SAR");
    expect(timeZoneOf("studio-ae")).toBe("Asia/Dubai");
    expect(timeZoneOf("market-sa")).toBe("Asia/Riyadh");
  });

  it("maps every profile's tags back to their app locale", () => {
    for (const profile of LOCALE_PROFILES) {
      for (const locale of LOCALES) expect(appLocaleOf(intlLocale(locale, profile))).toBe(locale);
    }
  });

  it("resolves the Saudi Arabic tag with Latin digits and the Gregorian calendar", () => {
    const options = new Intl.DateTimeFormat(intlLocale("ar", "market-sa")).resolvedOptions();
    expect(options.calendar).toBe("gregory");
    expect(options.numberingSystem).toBe("latn");
  });
});

describe("studio-ae output is unchanged", () => {
  it("is what the default produces", () => {
    for (const locale of LOCALES) {
      expect(intlLocale(locale)).toBe(intlLocale(locale, "studio-ae"));
      expect(formatNumber(1234567.5, locale)).toBe(
        formatNumber(1234567.5, locale, undefined, "studio-ae"),
      );
      expect(formatDate(SLOT, locale)).toBe(formatDate(SLOT, locale, undefined, "studio-ae"));
    }
  });

  it("formats exactly as before M1-02", () => {
    expect(formatNumber(1234567.5, "en")).toBe("1,234,567.5");
    expect(formatNumber(1234567.5, "ar")).toBe("1,234,567.5");
    expect(formatAed(250, "en")).toBe(`AED${NBSP}250`);
    expect(formatAed(250, "ar")).toBe(`${RLM}250${NBSP}AED`);
    expect(formatDate(SLOT, "en")).toBe("1 Nov 2026");
    expect(formatDate(SLOT, "ar")).toBe(`01${RLM}/11${RLM}/2026`);
    // Asia/Dubai (UTC+4): 13:00Z is 5:00 pm.
    expect(formatDate(SLOT, "en", { timeStyle: "short", dateStyle: undefined })).toBe("5:00 PM");
  });
});

describe("market-sa formatting", () => {
  it("formats numbers with Western digits in both languages", () => {
    expect(formatNumber(1234567.5, "en", undefined, "market-sa")).toBe("1,234,567.5");
    expect(formatNumber(1234567.5, "ar", undefined, "market-sa")).toBe("1,234,567.5");
  });

  it("formats dates day-first and Gregorian, in Riyadh time", () => {
    const long = { dateStyle: "full" } as const;
    expect(formatDate(SLOT, "en", long, "market-sa")).toBe("Sunday, 1 November 2026");
    expect(formatDate(SLOT, "ar", long, "market-sa")).toBe("الأحد، 1 نوفمبر 2026");
    expect(formatDate(SLOT, "en", undefined, "market-sa")).toBe("1 Nov 2026");
    // Never US month-first (11/1/2026), which reads as 11 January in Saudi Arabia.
    expect(formatDate(SLOT, "en", { dateStyle: "short" }, "market-sa")).toBe("01/11/2026");
  });

  it("never produces Hijri dates or Arabic-Indic digits in Arabic", () => {
    const text = formatDate(SLOT, "ar", { dateStyle: "full", timeStyle: "short" }, "market-sa");
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
    expect(text).not.toMatch(HIJRI_MONTHS);
    expect(text).toMatch(/2026/);
  });

  it("uses Asia/Riyadh (UTC+3), one hour behind the studio", () => {
    const time = { timeStyle: "short", dateStyle: undefined } as const;
    expect(formatDate(SLOT, "en", time, "market-sa")).toBe("4:00 pm");
    expect(formatDate(SLOT, "ar", time, "market-sa")).toBe("4:00 م");
  });
});

describe("pinning can't be undone through options", () => {
  it("refuses numberingSystem and calendar at the type level", () => {
    // @ts-expect-error numberingSystem would override -u-nu-latn
    formatNumber(1, "ar", { numberingSystem: "arab" }, "market-sa");
    // @ts-expect-error calendar would override -u-ca-gregory
    formatDate(SLOT, "ar", { calendar: "islamic-umalqura" }, "market-sa");
    // @ts-expect-error numberingSystem would override -u-nu-latn
    formatDate(SLOT, "ar", { numberingSystem: "arab" });
  });
});
