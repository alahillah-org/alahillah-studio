// next-intl request config for the studio (docs/research/2026-10-04-P1-03-next-intl.md). The
// studio interface is English (plan §15.4) and has no [locale] segment. Pages that show Arabic,
// such as the UI kit gallery, ask for it explicitly: getTranslations({ locale, namespace }).
import { appLocaleOf, intlLocale } from "@alahillah/i18n";
import { getRequestConfig } from "next-intl/server";
import { MESSAGES } from "./messages";

export default getRequestConfig(async ({ locale: requested }) => {
  const locale = requested ? appLocaleOf(requested) : "en";
  return {
    locale: intlLocale(locale),
    messages: MESSAGES[locale],
    timeZone: "Asia/Dubai",
    // A missing or broken message fails the page; it never falls back to another language.
    onError(error) {
      throw error;
    },
  };
});
