// The message namespaces the studio renders: its own, the UI kit's `common` and the catalog editors.
import arCatalog from "@alahillah/i18n/messages/ar/catalog.json";
import arCommon from "@alahillah/i18n/messages/ar/common.json";
import arStudio from "@alahillah/i18n/messages/ar/studio.json";
import enCatalog from "@alahillah/i18n/messages/en/catalog.json";
import enCommon from "@alahillah/i18n/messages/en/common.json";
import enStudio from "@alahillah/i18n/messages/en/studio.json";
import type { AppMessages, Locale } from "@alahillah/i18n";

export const MESSAGES = {
  en: { catalog: enCatalog, common: enCommon, studio: enStudio },
  ar: { catalog: arCatalog, common: arCommon, studio: arStudio },
} satisfies Record<Locale, Pick<AppMessages, "catalog" | "common" | "studio">>;
