// next-intl request config for the static export (docs/research/2026-10-04-P1-03-next-intl.md).
// The locale comes from the root `[locale]` segment through `next/root-params`, so no proxy and
// no setRequestLocale are needed. Translations run in Server Components only: customer sites ship
// no i18n JavaScript.
import { intlLocale, isLocale } from "@alahillah/i18n";
import { notFound } from "next/navigation";
import { locale as rootLocale } from "next/root-params";
import { getRequestConfig } from "next-intl/server";
import { MESSAGES } from "./messages";

export default getRequestConfig(async () => {
  const locale = await rootLocale();
  if (!isLocale(locale)) notFound();
  return {
    // The pinned tag (ar-AE-u-nu-latn) keeps ICU numbers and dates in Western digits.
    locale: intlLocale(locale),
    messages: MESSAGES[locale],
    timeZone: "Asia/Dubai",
    // A missing or broken message fails the build; it never shows English or a key on a page.
    onError(error) {
      throw error;
    },
  };
});
