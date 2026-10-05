import { directionOf, intlLocale, isLocale, LOCALES } from "@alahillah/i18n";
import "@alahillah/ui/fonts/alexandria-noto-kufi.css";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import "../../../globals.css";

// Root layout of the section gallery: one real page per language with its own <html lang dir>, as
// on a customer site. Sections are server components; only their small client parts hydrate.
export const dynamicParams = false;

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

type Params = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getTranslations({
    locale: intlLocale(locale),
    namespace: "studio.sectionGallery",
  });
  return { title: t("documentTitle"), robots: { index: false, follow: false } };
}

export default async function SectionGalleryLayout({
  children,
  params,
}: Params & { children: ReactNode }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html lang={locale} dir={directionOf(locale)}>
      <body className="min-h-screen bg-slate-100 antialiased">{children}</body>
    </html>
  );
}
