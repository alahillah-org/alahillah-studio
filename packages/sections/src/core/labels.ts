// UI strings sections show (button names, form labels). They live in the shared `site` catalogs of
// @alahillah/i18n, so the parity test keeps English and Arabic in step.
import type { Locale } from "@alahillah/i18n";
import arSite from "@alahillah/i18n/messages/ar/site.json" with { type: "json" };
import enSite from "@alahillah/i18n/messages/en/site.json" with { type: "json" };

export type SectionLabels = (typeof enSite)["sections"] &
  Pick<typeof enSite, "mainNavigation" | "skipToContent">;

function labels(site: typeof enSite): SectionLabels {
  return {
    ...site.sections,
    mainNavigation: site.mainNavigation,
    skipToContent: site.skipToContent,
  };
}

const LABELS: Record<Locale, SectionLabels> = { en: labels(enSite), ar: labels(arSite) };

export function labelsFor(locale: Locale): SectionLabels {
  return LABELS[locale];
}
