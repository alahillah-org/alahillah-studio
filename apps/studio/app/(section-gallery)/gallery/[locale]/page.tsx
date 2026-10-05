import { THEME_PRESETS, themeToCssVariables } from "@alahillah/engine";
import { intlLocale, isLocale } from "@alahillah/i18n";
import {
  FloatingContact,
  localize,
  renderSection,
  sampleContext,
  sampleServices,
  SECTIONS,
} from "@alahillah/sections";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";

// Every section × variant with the sample company (P1-06 acceptance criterion 2). Each item is a
// screenshot target: [data-gallery-item="<Type>/<variant>"]. The theme is the default preset.
const THEME = themeToCssVariables(THEME_PRESETS["fresh-blue"]) as CSSProperties;

export default async function SectionGalleryPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getTranslations({
    locale: intlLocale(locale),
    namespace: "studio.sectionGallery",
  });
  const ctx = {
    ...sampleContext(locale, "/section-placeholders"),
    // ServiceDetail shows the service of its page; the gallery uses the first one.
    currentService: sampleServices(locale)[0],
  };

  return (
    <main style={THEME} className="space-y-10 py-8">
      <header className="mx-auto max-w-6xl px-4 text-start">
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="mt-1 text-slate-600">{t("intro")}</p>
      </header>
      {SECTIONS.flatMap((section) =>
        section.variants.map((variant) => {
          const stored = {
            type: section.type,
            props: { id: `${section.type}-${variant}`, ...section.defaultProps, variant },
          };
          const localized = localize(stored, locale);
          return (
            <article
              key={`${section.type}/${variant}`}
              aria-label={`${section.type} ${variant}`}
              className="mx-auto max-w-[1400px]"
            >
              {/* Studio chrome is English (plan §15.4): section ids, not translated text. */}
              <p lang="en" dir="ltr" className="px-4 pb-2 font-mono text-sm text-slate-600">
                {section.type} · {variant}
              </p>
              <div
                data-gallery-item={`${section.type}/${variant}`}
                className="overflow-hidden bg-white shadow-sm"
              >
                {localized ? renderSection(localized, ctx) : null}
              </div>
            </article>
          );
        }),
      )}
      <article aria-label="FloatingContact" className="mx-auto max-w-[1400px]">
        <p className="px-4 pb-2 text-sm text-slate-600">{t("floatingContact")}</p>
        {/* A transform makes this box the containing block of the fixed button. */}
        <div
          data-gallery-item="FloatingContact/both"
          className="relative h-44 [transform:translateZ(0)] bg-white shadow-sm"
        >
          <FloatingContact ctx={ctx} mode="both" />
        </div>
      </article>
    </main>
  );
}
