/**
 * Money (ADR-0025): stored as integer halalas (1 riyal = 100 halalas), shown in SAR.
 *
 * Display: always two decimals, `SAR 45.00` / `‏45.00 ر.س.‏`. That is CLDR's default for SAR and
 * the convention on Saudi tax invoices, and it keeps totals aligned in order summaries. The new
 * riyal sign U+20C1 is not used: CLDR 48 doesn't emit it and none of our fonts draw it
 * (docs/research/2026-10-31-M1-02-saudi-locale.md §2).
 */
import { currencyOf, intlLocale, type Locale, type LocaleProfile } from "@alahillah/i18n";

/** Profiles whose currency has halalas. Passing the studio profile is a type error. */
export type MarketProfile = Extract<LocaleProfile, "market-sa">;
export const MARKET_PROFILE: MarketProfile = "market-sa";

const HALALAS_PER_RIYAL = 100;

const formatters = new Map<string, Intl.NumberFormat>();

function moneyFormatter(locale: Locale, profile: MarketProfile): Intl.NumberFormat {
  const tag = intlLocale(locale, profile);
  let formatter = formatters.get(tag);
  if (!formatter) {
    formatter = new Intl.NumberFormat(tag, {
      style: "currency",
      currency: currencyOf(profile),
      currencyDisplay: "symbol",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    formatters.set(tag, formatter);
  }
  return formatter;
}

/**
 * The exact decimal string of an amount in halalas, e.g. 4550 → "45.50", -5 → "-0.05". Integer
 * arithmetic only, so no binary-float rounding can creep in.
 */
export function halalasToDecimal(halalas: number): Intl.StringNumericLiteral {
  assertHalalas(halalas);
  const sign = halalas < 0 ? "-" : "";
  const magnitude = Math.abs(halalas);
  const fraction = magnitude % HALALAS_PER_RIYAL;
  // Exact: magnitude - fraction is a multiple of 100 and a safe integer.
  const riyals = (magnitude - fraction) / HALALAS_PER_RIYAL;
  const decimal = `${sign}${riyals}.${String(fraction).padStart(2, "0")}`;
  if (!isDecimal(decimal)) throw new RangeError(`Not a decimal amount: ${decimal}`);
  return decimal;
}

function isDecimal(text: string): text is Intl.StringNumericLiteral & `${number}` {
  return /^-?\d+\.\d{2}$/.test(text);
}

/**
 * Formats an amount stored in halalas: `formatMoneyHalalas(4550, "en")` → `SAR 45.50`,
 * `formatMoneyHalalas(4550, "ar")` → `‏45.50 ر.س.‏` (Latin digits; U+200F marks from CLDR).
 * Throws a RangeError for anything that isn't a whole, safe number of halalas.
 *
 * In UI, wrap the result in `<bdi>`, never `dir="ltr"`: `<bdi>` takes RTL from the Arabic string's
 * leading RLM and LTR from `SAR`, while `dir="ltr"` would put `ر.س.` on the wrong side.
 */
export function formatMoneyHalalas(
  halalas: number,
  locale: Locale,
  profile: MarketProfile = MARKET_PROFILE,
): string {
  // A decimal string keeps the value exact in engines with Intl.NumberFormat v3; older engines
  // convert it to the same number a float would give.
  return moneyFormatter(locale, profile).format(halalasToDecimal(halalas));
}

function assertHalalas(halalas: number): void {
  if (!Number.isSafeInteger(halalas)) {
    throw new RangeError(`Money must be a whole number of halalas, got ${String(halalas)}`);
  }
}
