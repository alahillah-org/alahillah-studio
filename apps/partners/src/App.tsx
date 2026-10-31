// The M1-01 placeholder: the app's name and a short promise in the visitor's language, and a
// link to the other language. No data, no sign-in (those arrive in M1-03 and later).
import { LOCALES, type Locale } from "@alahillah/i18n";
import arCommon from "@alahillah/i18n/messages/ar/common.json";
import arPartners from "@alahillah/i18n/messages/ar/partners.json";
import enCommon from "@alahillah/i18n/messages/en/common.json";
import enPartners from "@alahillah/i18n/messages/en/partners.json";
import type { AppMessages } from "@alahillah/i18n";
import { IntlProvider, useTranslations } from "use-intl";
import { homePath, intlTag, TIME_ZONE } from "./locale";

export const MESSAGES = {
  en: { common: enCommon, partners: enPartners },
  ar: { common: arCommon, partners: arPartners },
} satisfies Record<Locale, Pick<AppMessages, "common" | "partners">>;

function Placeholder({ locale }: { locale: Locale }) {
  const t = useTranslations("partners.placeholder");
  const language = useTranslations("common.language");
  const other = LOCALES.find((candidate) => candidate !== locale) ?? locale;
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-6 px-6 py-12 text-start">
      <p className="text-muted-foreground text-sm font-medium">{t("title")}</p>
      <h1 className="text-3xl font-bold text-balance">{t("heading")}</h1>
      <p className="text-muted-foreground text-lg">{t("body")}</p>
      <p>
        <a
          className="text-primary underline underline-offset-4"
          href={homePath(other)}
          hrefLang={other}
          lang={other}
        >
          {language(other)}
        </a>
      </p>
    </main>
  );
}

export function App({ locale }: { locale: Locale }) {
  return (
    <IntlProvider
      locale={intlTag(locale)}
      messages={MESSAGES[locale]}
      timeZone={TIME_ZONE}
      onError={(error) => {
        // Missing text must never fall back to the other language (CLAUDE.md rule 3).
        if (import.meta.env.DEV) throw error;
        console.error(error);
      }}
    >
      <Placeholder locale={locale} />
    </IntlProvider>
  );
}
