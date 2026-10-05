// The message namespaces the studio renders: its own, plus the UI kit's `common`.
import arCommon from "@alahillah/i18n/messages/ar/common.json";
import arStudio from "@alahillah/i18n/messages/ar/studio.json";
import enCommon from "@alahillah/i18n/messages/en/common.json";
import enStudio from "@alahillah/i18n/messages/en/studio.json";
import type { AppMessages, Locale } from "@alahillah/i18n";

export const MESSAGES = {
  en: { common: enCommon, studio: enStudio },
  ar: { common: arCommon, studio: arStudio },
} satisfies Record<Locale, Pick<AppMessages, "common" | "studio">>;
