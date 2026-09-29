/**
 * Shared locale utilities for every app (studio, renderer, portal, api).
 *
 * Arabic formatting uses the `ar-AE-u-nu-latn` locale: UAE conventions with
 * Western digits (0-9) and the Gregorian calendar. Never format with bare "ar"
 * or "ar-SA", which can produce Arabic-Indic digits and the Hijri calendar
 * depending on the JavaScript engine. See docs/plan/technical-plan.md §22.
 */

export const LOCALES = ["en", "ar"] as const;
export type Locale = (typeof LOCALES)[number];
export type Direction = "ltr" | "rtl";

/** A piece of content stored in both languages, e.g. a service name. */
export type Localized<T = string> = Record<Locale, T>;

export const DEFAULT_LOCALE: Locale = "en";

const INTL_LOCALE: Record<Locale, string> = {
  en: "en-AE",
  ar: "ar-AE-u-nu-latn",
};

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

export function directionOf(locale: Locale): Direction {
  return locale === "ar" ? "rtl" : "ltr";
}

/** The BCP 47 tag to pass to Intl APIs for a site locale. */
export function intlLocale(locale: Locale): string {
  return INTL_LOCALE[locale];
}

export function formatNumber(value: number, locale: Locale, options?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(intlLocale(locale), options).format(value);
}

/**
 * Formats an amount in UAE dirhams. Uses the ISO code display ("AED") because
 * the new Dirham sign (U+20C3) is not yet supported by most fonts.
 */
export function formatAed(amount: number, locale: Locale) {
  return new Intl.NumberFormat(intlLocale(locale), {
    style: "currency",
    currency: "AED",
    currencyDisplay: "code",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(date: Date, locale: Locale, options?: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: "medium",
    timeZone: "Asia/Dubai",
    ...options,
  }).format(date);
}

/**
 * Returns the text for a locale, or null when it is missing or blank.
 * Callers must hide the item when this returns null: never fall back to
 * English on Arabic pages.
 */
export function pickLocalized(value: Partial<Localized> | null | undefined, locale: Locale) {
  const text = value?.[locale]?.trim();
  return text ? text : null;
}
