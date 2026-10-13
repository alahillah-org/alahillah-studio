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

/** Icons for the sample highlights, in order (the defaults have none). */
const SAMPLE_ICONS = ["badge-check", "clock", "sparkles", "shield-check"] as const;

type Showcase = {
  key: string;
  type: string;
  props: Record<string, unknown>;
  /** Optional theme tokens on top of the default preset (P1-19). */
  tokens?: Record<string, string>;
};

/**
 * The optional looks of P1-19 (appearance props and theme tokens), each a screenshot target like
 * the variants above, so their look is under regression protection too.
 */
function showcases(): Showcase[] {
  const about = SECTIONS.find((section) => section.type === "About")?.defaultProps ?? {};
  const highlights = Array.isArray(about["highlights"]) ? about["highlights"] : [];
  const withIcons = highlights.map((item, index) => ({
    ...(item as Record<string, unknown>),
    icon: SAMPLE_ICONS[index % SAMPLE_ICONS.length],
  }));
  return [
    {
      key: "About/highlights+icons+gradient",
      type: "About",
      props: { variant: "highlights", grid: "auto", background: "gradient", highlights: withIcons },
    },
    {
      key: "About/highlights+numbered",
      type: "About",
      props: { variant: "highlights", grid: "auto", numbered: true },
    },
    {
      key: "ServicesGrid/cards+auto+elevated",
      type: "ServicesGrid",
      props: { variant: "cards", grid: "auto", cardStyle: "elevated" },
    },
    {
      key: "Testimonials/cards+sample+auto",
      type: "Testimonials",
      props: { variant: "cards", grid: "auto", sample: true },
    },
    {
      key: "Tokens/pill+compact+raised",
      type: "About",
      props: { variant: "highlights", grid: "auto", highlights: withIcons },
      tokens: themeToCssVariables({
        ...THEME_PRESETS["fresh-blue"],
        buttonStyle: "pill",
        density: "compact",
        shadow: "raised",
      }),
    },
    {
      key: "Tokens/square+airy+none",
      type: "CTABand",
      props: { variant: "tint" },
      tokens: themeToCssVariables({
        ...THEME_PRESETS["fresh-blue"],
        buttonStyle: "square",
        density: "airy",
        shadow: "none",
      }),
    },
  ];
}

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
      {showcases().map((item) => {
        const section = SECTIONS.find((candidate) => candidate.type === item.type);
        const stored = {
          type: item.type,
          props: {
            id: item.key.replace(/[^a-z0-9]+/gi, "-"),
            ...section?.defaultProps,
            ...item.props,
          },
        };
        const localized = localize(stored, locale);
        return (
          <article key={item.key} aria-label={item.key} className="mx-auto max-w-[1400px]">
            <p lang="en" dir="ltr" className="px-4 pb-2 font-mono text-sm text-slate-600">
              {item.key}
            </p>
            <div
              data-gallery-item={item.key}
              style={item.tokens as CSSProperties | undefined}
              className="overflow-hidden bg-white shadow-sm"
            >
              {localized ? renderSection(localized, ctx) : null}
            </div>
          </article>
        );
      })}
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
