/**
 * Saudi mobile numbers (ADR-0025): stored and sent as E.164, `+9665XXXXXXXX`.
 *
 * Accepted input: `05XXXXXXXX`, `5XXXXXXXX`, `+9665…`, `9665…`, `009665…`, and the common slip
 * `+966 05…`; with spaces, dashes, dots, parentheses or bidi marks; with Western, Arabic-Indic
 * (٠-٩) or Persian (۰-۹) digits, as Arabic keyboards type them.
 *
 * Only allocated mobile ranges pass, so a typo is caught before a paid OTP SMS goes out. Landlines
 * (`013…`), toll-free (`800…`), unified (`92…`) and foreign numbers are refused.
 */

/**
 * National significant number of a Saudi mobile (9 digits, after `0` or `+966`).
 * Source: libphonenumber `resources/PhoneNumberMetadata.xml`, territory SA, `<mobile>` pattern,
 * fetched 2026-10-31 (docs/research/2026-10-31-M1-02-saudi-locale.md §3). `52x` and `5799x` are
 * unallocated. When a new range opens, update this pattern and its test table together.
 */
const SAUDI_MOBILE_NSN = /^(?:579[0-8]\d{5}|5(?:[013-689]\d|7[0-8])\d{6})$/;

const COUNTRY_CODE = "966";

/** Longest input worth parsing: `+966 (0) 55-123-4567` with generous spacing fits easily. */
const MAX_INPUT_LENGTH = 32;

/** A normalised Saudi mobile number in E.164 form. */
export type SaudiMobile = `+9665${string}`;

const ARABIC_INDIC_ZERO = 0x0660;
const PERSIAN_ZERO = 0x06f0;

/** Turns ٠-٩ and ۰-۹ into 0-9. */
function toLatinDigits(text: string): string {
  return text.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) => {
    const code = digit.charCodeAt(0);
    const zero = code >= PERSIAN_ZERO ? PERSIAN_ZERO : ARABIC_INDIC_ZERO;
    return String(code - zero);
  });
}

// Separators people type or paste: spaces (incl. no-break and narrow no-break), dashes (incl.
// U+2010-2015), dots, slashes, parentheses, and invisible marks copied from RTL text that don't
// change how the digits display: LRM, RLM, ALM (U+061C), isolates, zero-width characters, BOM.
const SEPARATORS = /[\s\u00a0\u202f\u2010-\u2015\-./()\u061c\u200b-\u200f\u2066-\u2069\ufeff]/g;

// Embeddings and overrides (U+202A-202E) reorder what is shown, so the number a person sees
// could differ from the one stored and texted. Refused, never stripped.
const BIDI_OVERRIDES = /[\u202a-\u202e]/;

/**
 * Returns the number as E.164 (`+966551234567`), or null if it isn't a Saudi mobile number.
 */
export function normaliseSaudiMobile(input: string): SaudiMobile | null {
  const trimmed = input.trim();
  if (trimmed.length > MAX_INPUT_LENGTH) return null;
  if (BIDI_OVERRIDES.test(trimmed)) return null;
  const compact = toLatinDigits(trimmed).replace(SEPARATORS, "");

  let digits: string;
  if (compact.startsWith("+")) digits = compact.slice(1);
  else if (compact.startsWith("00")) digits = compact.slice(2);
  else digits = compact;
  if (!/^\d+$/.test(digits)) return null;

  let national: string;
  if (digits.startsWith(COUNTRY_CODE) && digits.length >= COUNTRY_CODE.length + 9) {
    national = digits.slice(COUNTRY_CODE.length);
    // `+966 05…`: the trunk 0 doesn't belong after the country code, but the intent is clear.
    if (national.length === 10 && national.startsWith("0")) national = national.slice(1);
  } else if (compact.startsWith("+") || compact.startsWith("00")) {
    return null; // Another country's code.
  } else if (digits.length === 10 && digits.startsWith("0")) {
    national = digits.slice(1);
  } else {
    national = digits;
  }

  // Every mobile NSN starts with 5, which the E.164 type spells out.
  return SAUDI_MOBILE_NSN.test(national) ? `+9665${national.slice(1)}` : null;
}

/** True if the input is a Saudi mobile number in any accepted form. */
export function isSaudiMobile(input: string): boolean {
  return normaliseSaudiMobile(input) !== null;
}
