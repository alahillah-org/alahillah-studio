/**
 * Slot times (ADR-0025): stored as `timestamptz`, always shown in Asia/Riyadh (UTC+3, no DST),
 * Gregorian, Latin digits, 12-hour clock: `Sunday, 1 November 2026` · `4:00 pm` /
 * `الأحد، 1 نوفمبر 2026` · `4:00 م`. Never the device's time zone: a customer travelling abroad
 * must see the time the partner will actually arrive.
 */
import { formatDate, type Locale } from "@alahillah/i18n";
import { MARKET_PROFILE, type MarketProfile } from "./money.ts";

/** A `Date`, or a timestamp string with an explicit offset as Supabase returns it. */
export type Instant = Date | string;

// ISO 8601 / Postgres `timestamptz` text: date, `T` or space, time, then `Z` or an offset
// (`+03`, `+0300`, `+03:00`). A timestamp without an offset is refused: JavaScript would read it
// in the device's time zone and shift the slot.
const TIMESTAMP =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(\.\d{1,9})?)?(?:(Z)|([+-])(\d{2})(?::?(\d{2}))?)$/i;

/** Parses a slot timestamp. Throws a RangeError for an invalid value or a missing offset. */
export function toInstant(value: Instant): Date {
  const date = typeof value === "string" ? parseTimestamp(value) : new Date(value.getTime());
  if (Number.isNaN(date.getTime())) throw new RangeError("Invalid slot time");
  return date;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Every field is range-checked, because engines disagree on impossible dates: V8 rolls
 * `2026-02-30` over to 2 March, others return Invalid Date. `24:00` is refused for the same reason.
 */
function parseTimestamp(value: string): Date {
  const match = TIMESTAMP.exec(value.trim());
  if (!match) throw new RangeError("Slot time needs a date, a time and an offset");
  const [, y, mo, d, h, mi, sec, fraction, zulu, sign, oh, om] = match;
  const year = Number(y);
  const month = Number(mo);
  const day = Number(d);
  const hour = Number(h);
  const minute = Number(mi);
  const second = Number(sec ?? "0");
  const offsetHours = Number(oh ?? "0");
  const offsetMinutes = Number(om ?? "0");
  const valid =
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInMonth(year, month) &&
    hour <= 23 &&
    minute <= 59 &&
    second <= 59 &&
    offsetHours <= 14 &&
    offsetMinutes <= 59;
  if (!valid) throw new RangeError("Slot time is not a real date and time");

  // Milliseconds from the digits themselves (".123456" → 123), not float arithmetic.
  const millis = Number(`${(fraction ?? ".").slice(1)}000`.slice(0, 3));
  // setUTCFullYear, not Date.UTC, which maps years 0-99 to 1900-1999.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, millis);
  const offset = zulu ? 0 : (sign === "-" ? -1 : 1) * (offsetHours * 60 + offsetMinutes);
  return new Date(date.getTime() - offset * 60_000);
}

/** The slot's day: `Sunday, 1 November 2026` / `الأحد، 1 نوفمبر 2026`. */
export function formatSlotDate(
  value: Instant,
  locale: Locale,
  profile: MarketProfile = MARKET_PROFILE,
): string {
  return formatDate(toInstant(value), locale, { dateStyle: "full" }, profile);
}

/** The slot's time of day: `4:00 pm` / `4:00 م`. */
export function formatSlotTime(
  value: Instant,
  locale: Locale,
  profile: MarketProfile = MARKET_PROFILE,
): string {
  return formatDate(
    toInstant(value),
    locale,
    { dateStyle: undefined, hour: "numeric", minute: "2-digit", hourCycle: "h12" },
    profile,
  );
}
