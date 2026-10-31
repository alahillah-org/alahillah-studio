// Language, direction and URLs of the placeholder. Arabic is the default language: `/` is
// Arabic (RTL) and `/en/` is English (LTR), so the Arabic page needs no prefix.
//
// Formatting uses the studio's pinned tags from `@alahillah/i18n` for now. M1-02 adds the
// `market-sa` locale profile (ADR-0025), which replaces intlTag() and TIME_ZONE below; the
// placeholder formats no number or date, so nothing visible changes then.
import { directionOf, intlLocale, type IntlTag, type Locale } from "@alahillah/i18n";

export const DEFAULT_LOCALE: Locale = "ar";

/** The Saudi time zone (UTC+3) the marketplace runs in (ADR-0025). */
export const TIME_ZONE = "Asia/Riyadh";

export function intlTag(locale: Locale): IntlTag {
  return intlLocale(locale);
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
