// The portal's messages and providers (use-intl; docs/research/2026-10-04-P1-03-next-intl.md).
// Only the `common` and `portal` namespaces reach this public bundle.
import { intlLocale, type AppMessages, type Locale } from "@alahillah/i18n";
import arCommon from "@alahillah/i18n/messages/ar/common.json";
import arPortal from "@alahillah/i18n/messages/ar/portal.json";
import enCommon from "@alahillah/i18n/messages/en/common.json";
import enPortal from "@alahillah/i18n/messages/en/portal.json";
import { UiLocaleProvider } from "@alahillah/ui/components/direction";
import type { ReactNode } from "react";
import { IntlProvider } from "use-intl";

export const MESSAGES = {
  en: { common: enCommon, portal: enPortal },
  ar: { common: arCommon, portal: arPortal },
} satisfies Record<Locale, Pick<AppMessages, "common" | "portal">>;

/**
 * Messages, formatting (pinned Intl tag: Western digits, Asia/Dubai) and the UI kit's direction
 * for one language. A missing message throws in development and tests; in production it is
 * logged and the key is shown, never the other language.
 */
export function PortalIntl({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <IntlProvider
      locale={intlLocale(locale)}
      messages={MESSAGES[locale]}
      timeZone="Asia/Dubai"
      onError={(error) => {
        if (import.meta.env.DEV) throw error;
        console.error(error);
      }}
    >
      <UiLocaleProvider locale={locale}>{children}</UiLocaleProvider>
    </IntlProvider>
  );
}
