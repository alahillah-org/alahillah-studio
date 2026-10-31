import { describe, expect, it } from "vitest";
import { formatSlotDate, formatSlotTime, toInstant } from "./index.ts";

const ARABIC_INDIC_DIGITS = /[٠-٩۰-۹]/;
const HIJRI = /محرم|صفر|ربيع|جمادى|رجب|شعبان|رمضان|شوال|ذو القعدة|ذو الحجة|هـ/;

describe("slot at 2026-11-01T13:00:00Z (AC 3)", () => {
  const slot = "2026-11-01T13:00:00Z";

  it("shows 4:00 pm Riyadh time in both languages", () => {
    expect(formatSlotTime(slot, "en")).toBe("4:00 pm");
    expect(formatSlotTime(slot, "ar")).toBe("4:00 م");
  });

  it("shows a Gregorian date in both languages", () => {
    expect(formatSlotDate(slot, "en")).toBe("Sunday, 1 November 2026");
    expect(formatSlotDate(slot, "ar")).toBe("الأحد، 1 نوفمبر 2026");
    expect(formatSlotDate(slot, "ar")).not.toMatch(HIJRI);
    expect(formatSlotDate(slot, "ar")).not.toMatch(ARABIC_INDIC_DIGITS);
  });

  it("gives the same result for a Date and for Postgres timestamptz text", () => {
    for (const value of [
      new Date(slot),
      "2026-11-01T13:00:00.000Z",
      "2026-11-01T13:00:00+00:00",
      "2026-11-01 13:00:00+00",
      "2026-11-01T16:00:00+03:00",
      "2026-11-01T16:00:00+0300",
    ]) {
      expect(formatSlotTime(value, "en")).toBe("4:00 pm");
      expect(formatSlotDate(value, "en")).toBe("Sunday, 1 November 2026");
    }
  });
});

describe("Riyadh midnight", () => {
  it("moves to the next day at 21:00 UTC", () => {
    expect(formatSlotDate("2026-11-01T20:59:00Z", "en")).toBe("Sunday, 1 November 2026");
    expect(formatSlotTime("2026-11-01T20:59:00Z", "en")).toBe("11:59 pm");
    expect(formatSlotDate("2026-11-01T21:00:00Z", "en")).toBe("Monday, 2 November 2026");
    expect(formatSlotTime("2026-11-01T21:00:00Z", "en")).toBe("12:00 am");
    expect(formatSlotDate("2026-11-01T21:30:00Z", "ar")).toBe("الاثنين، 2 نوفمبر 2026");
    expect(formatSlotTime("2026-11-01T21:30:00Z", "ar")).toBe("12:30 ص");
  });

  it("is a day where the UTC date is still the previous one", () => {
    // 2026-12-31T22:00Z is already 1 January 2027 in Riyadh.
    expect(formatSlotDate("2026-12-31T22:00:00Z", "en")).toBe("Friday, 1 January 2027");
  });
});

describe("toInstant", () => {
  it("refuses a timestamp without an offset (it would use the device's time zone)", () => {
    expect(() => toInstant("2026-11-01T13:00:00")).toThrow(RangeError);
    expect(() => toInstant("2026-11-01 13:00")).toThrow(RangeError);
  });

  it("refuses values that aren't timestamps", () => {
    for (const bad of ["", "tomorrow", "2026-11-01", "2026-13-01T13:00:00Z"]) {
      expect(() => toInstant(bad)).toThrow(RangeError);
    }
    expect(() => toInstant(new Date(Number.NaN))).toThrow(RangeError);
  });

  it("refuses impossible dates and times instead of rolling them over (V8 would)", () => {
    for (const bad of [
      "2026-02-30T10:00:00+03:00",
      "2026-02-31 10:00+03",
      "2026-04-31T10:00:00Z",
      "2026-02-29T10:00:00Z", // 2026 isn't a leap year
      "2026-11-01T24:00:00Z",
      "2026-11-01T13:60:00Z",
      "2026-11-01T13:00:60Z",
      "2026-00-10T13:00:00Z",
      "2026-11-01T13:00:00+15:00",
      "2026-11-01T13:00:00+03:60",
    ]) {
      expect(() => toInstant(bad), bad).toThrow(RangeError);
    }
  });

  it("accepts real edge dates and keeps fractional seconds", () => {
    expect(toInstant("2028-02-29T00:00:00Z").toISOString()).toBe("2028-02-29T00:00:00.000Z");
    expect(toInstant("2026-11-01T13:00:00.250+00").toISOString()).toBe("2026-11-01T13:00:00.250Z");
    expect(toInstant("2026-11-01T13:00:00.123456+00:00").toISOString()).toBe(
      "2026-11-01T13:00:00.123Z",
    );
    expect(toInstant("2026-11-01T09:30:00-03:30").toISOString()).toBe("2026-11-01T13:00:00.000Z");
    expect(toInstant("2026-11-01T13:00:00.009Z").getUTCMilliseconds()).toBe(9);
    // PostgREST text with microseconds, as a slot copied from now() would come back.
    expect(toInstant("2026-11-01 13:00:00.123456+00").toISOString()).toBe(
      "2026-11-01T13:00:00.123Z",
    );
    expect(toInstant("0050-01-01T00:00:00Z").getUTCFullYear()).toBe(50);
  });

  it("copies a Date instead of sharing it", () => {
    const date = new Date("2026-11-01T13:00:00Z");
    expect(toInstant(date)).not.toBe(date);
    expect(toInstant(date).getTime()).toBe(date.getTime());
  });
});
