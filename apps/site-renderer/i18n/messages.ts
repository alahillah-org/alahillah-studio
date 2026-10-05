// The message namespaces a customer site renders. Static imports of the shared catalogs: only
// `common` and `site` reach this app, never the portal or studio strings.
import arCommon from "@alahillah/i18n/messages/ar/common.json";
import arSite from "@alahillah/i18n/messages/ar/site.json";
import enCommon from "@alahillah/i18n/messages/en/common.json";
import enSite from "@alahillah/i18n/messages/en/site.json";
import type { AppMessages, Locale } from "@alahillah/i18n";

export const MESSAGES = {
  en: { common: enCommon, site: enSite },
  ar: { common: arCommon, site: arSite },
} satisfies Record<Locale, Pick<AppMessages, "common" | "site">>;
