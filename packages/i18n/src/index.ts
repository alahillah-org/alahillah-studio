/**
 * Shared locale utilities for every app (studio, renderer, portal, api, marketplace).
 *
 * Formatting goes through a locale profile (ADR-0025):
 * - `studio-ae` (default): `en-AE` / `ar-AE-u-nu-latn`, AED, Asia/Dubai. Everything the studio,
 *   site renderer, portal and api format. Its output must never change.
 * - `market-sa`: `en-001` / `ar-SA-u-nu-latn-ca-gregory`, SAR, Asia/Riyadh. Marketplace only.
 *
 * Both Arabic tags pin Western digits (0-9) and the Gregorian calendar. Never format with bare "ar"
 * or "ar-SA", which can produce Arabic-Indic digits and the Hijri calendar depending on the
 * JavaScript engine (WebKit picks Umm al-Qura). See docs/plan/technical-plan.md §22 and
 * docs/research/2026-10-31-M1-02-saudi-locale.md. Lint enforces it (`alahillah/pinned-intl-locale`).
 */

export const LOCALES = ["en", "ar"] as const;
export type Locale = (typeof LOCALES)[number];
export type Direction = "ltr" | "rtl";

/** A piece of content stored in both languages, e.g. a service name. */
export type Localized<T = string> = Record<Locale, T>;

export const DEFAULT_LOCALE: Locale = "en";

/** A product's formatting conventions. `studio-ae` is the default everywhere. */
export const LOCALE_PROFILES = ["studio-ae", "market-sa"] as const;
export type LocaleProfile = (typeof LOCALE_PROFILES)[number];
export const DEFAULT_LOCALE_PROFILE: LocaleProfile = "studio-ae";

interface ProfileSettings {
  /** Pinned BCP 47 tag per app locale. */
  readonly tags: Readonly<Record<Locale, string>>;
  /** ISO 4217 code of the product's currency. */
  readonly currency: string;
  /** IANA time zone every date and time is shown in. */
  readonly timeZone: string;
}

const PROFILES = {
  "studio-ae": {
    tags: { en: "en-AE", ar: "ar-AE-u-nu-latn" },
    currency: "AED",
    timeZone: "Asia/Dubai",
  },
  // `en-001` (International English), not `en-SA`: CLDR has no en-SA, so engines fall back to US
  // English and print 11/1/2026 for 1 November. en-001 is day-first and 12-hour (ADR-0025 note).
  "market-sa": {
    tags: { en: "en-001", ar: "ar-SA-u-nu-latn-ca-gregory" },
    currency: "SAR",
    timeZone: "Asia/Riyadh",
  },
} as const satisfies Record<LocaleProfile, ProfileSettings>;

/** The pinned BCP 47 tag of a locale: what Intl APIs, next-intl and use-intl receive. */
export type IntlTag = (typeof PROFILES)[LocaleProfile]["tags"][Locale];

/**
 * Options that would undo a pinned tag: in ECMA-402 an explicit `numberingSystem` or `calendar`
 * option wins over the tag's `-u-nu-` / `-u-ca-` keys. Formatters refuse them at the type level.
 */
type UnpinningOptions = "calendar" | "numberingSystem";
export type PinnedNumberFormatOptions = Omit<Intl.NumberFormatOptions, "numberingSystem">;
export type PinnedDateTimeFormatOptions = Omit<Intl.DateTimeFormatOptions, UnpinningOptions>;

/** The ISO 4217 currency of a profile (AED for `studio-ae`, SAR for `market-sa`). */
export type ProfileCurrency = (typeof PROFILES)[LocaleProfile]["currency"];
export type ProfileTimeZone = (typeof PROFILES)[LocaleProfile]["timeZone"];

export { MESSAGE_NAMESPACES, type AppMessages, type MessageNamespace } from "./messages.ts";
export type { IntlConfig } from "./app-config.ts";

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

export function directionOf(locale: Locale): Direction {
  return locale === "ar" ? "rtl" : "ltr";
}

export function isLocaleProfile(value: string): value is LocaleProfile {
  return (LOCALE_PROFILES as readonly string[]).includes(value);
}

/** The BCP 47 tag to pass to Intl APIs for a locale, in a profile (`studio-ae` by default). */
export function intlLocale(
  locale: Locale,
  profile: LocaleProfile = DEFAULT_LOCALE_PROFILE,
): IntlTag {
  return PROFILES[profile].tags[locale];
}

/** The currency a profile formats prices in. */
export function currencyOf(profile: LocaleProfile): ProfileCurrency {
  return PROFILES[profile].currency;
}

/** The IANA time zone a profile shows dates and times in. */
export function timeZoneOf(profile: LocaleProfile): ProfileTimeZone {
  return PROFILES[profile].timeZone;
}

/**
 * The app locale of a pinned tag, e.g. the value of next-intl's `useLocale()`. Use the result for
 * `lang`, `dir` and URLs; the tag itself is only for formatting.
 */
export function appLocaleOf(tag: IntlTag): Locale {
  const locale = LOCALES.find((candidate) =>
    LOCALE_PROFILES.some((profile) => PROFILES[profile].tags[candidate] === tag),
  );
  // Never guess: an unknown tag must not turn an Arabic page into an English one.
  if (!locale) throw new Error(`Not a pinned Intl locale tag: ${String(tag)}`);
  return locale;
}

export function formatNumber(
  value: number,
  locale: Locale,
  options?: PinnedNumberFormatOptions,
  profile: LocaleProfile = DEFAULT_LOCALE_PROFILE,
) {
  return new Intl.NumberFormat(intlLocale(locale, profile), options).format(value);
}

/**
 * Formats an amount in UAE dirhams (studio only; the marketplace uses `formatMoneyHalalas` in
 * `@alahillah/market-domain`). Uses the ISO code display ("AED") because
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

/**
 * Formats a date in the profile's time zone (Asia/Dubai for `studio-ae`, Asia/Riyadh for
 * `market-sa`). `options.timeZone` may override it on purpose (opening hours use UTC).
 */
export function formatDate(
  date: Date,
  locale: Locale,
  options?: PinnedDateTimeFormatOptions,
  profile: LocaleProfile = DEFAULT_LOCALE_PROFILE,
) {
  return new Intl.DateTimeFormat(intlLocale(locale, profile), {
    dateStyle: "medium",
    timeZone: timeZoneOf(profile),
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
