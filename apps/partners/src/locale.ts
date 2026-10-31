// Language, direction and URLs of the placeholder. Arabic is the default language: `/` is
// Arabic (RTL) and `/en/` is English (LTR), so the Arabic page needs no prefix.
//
// Formatting uses the `market-sa` locale profile of `@alahillah/i18n` (ADR-0025): `en-001` /
// `ar-SA-u-nu-latn-ca-gregory`, SAR and Asia/Riyadh. Never the studio's UAE defaults.
import {
  directionOf,
  intlLocale,
  timeZoneOf,
  type IntlTag,
  type Locale,
  type LocaleProfile,
} from "@alahillah/i18n";

/** The marketplace's formatting conventions (ADR-0025). */
export const LOCALE_PROFILE = "market-sa" satisfies LocaleProfile;

export const DEFAULT_LOCALE: Locale = "ar";

/** The Saudi time zone (UTC+3) every date and time is shown in. */
export const TIME_ZONE = timeZoneOf(LOCALE_PROFILE);

/** The pinned tag IntlProvider receives: Latin digits and the Gregorian calendar in Arabic. */
export function intlTag(locale: Locale): IntlTag {
  return intlLocale(locale, LOCALE_PROFILE);
}

/** `/en` and `/en/…` are English; every other path is Arabic. */
export function localeFromPath(pathname: string): Locale {
  const first = pathname.split("/")[1];
  return first === "en" ? "en" : DEFAULT_LOCALE;
}

/** The home page of a language. */
export function homePath(locale: Locale): string {
  return locale === DEFAULT_LOCALE ? "/" : `/${locale}/`;
}

/** Sets `<html lang dir>` before the first render, so the page never flashes the wrong way. */
export function applyDocumentLocale(document: Document, locale: Locale): void {
  document.documentElement.lang = locale;
  document.documentElement.dir = directionOf(locale);
}
