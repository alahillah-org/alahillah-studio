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

const INTL_LOCALE = {
  en: "en-AE",
  ar: "ar-AE-u-nu-latn",
} as const satisfies Record<Locale, string>;

/** The pinned BCP 47 tag of a locale: what Intl APIs, next-intl and use-intl receive. */
export type IntlTag = (typeof INTL_LOCALE)[Locale];

export { MESSAGE_NAMESPACES, type AppMessages, type MessageNamespace } from "./messages.ts";
export type { IntlConfig } from "./app-config.ts";

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

export function directionOf(locale: Locale): Direction {
  return locale === "ar" ? "rtl" : "ltr";
}

/** The BCP 47 tag to pass to Intl APIs for a site locale. */
export function intlLocale(locale: Locale): IntlTag {
  return INTL_LOCALE[locale];
}

/**
 * The app locale of a pinned tag, e.g. the value of next-intl's `useLocale()`. Use the result for
 * `lang`, `dir` and URLs; the tag itself is only for formatting.
 */
export function appLocaleOf(tag: IntlTag): Locale {
  const locale = LOCALES.find((candidate) => INTL_LOCALE[candidate] === tag);
  // Never guess: an unknown tag must not turn an Arabic page into an English one.
  if (!locale) throw new Error(`Not a pinned Intl locale tag: ${String(tag)}`);
  return locale;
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
