import { directionOf, isLocale } from "@alahillah/i18n";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { publishedLocales } from "../../lib/site";
import { getSnapshot } from "../../lib/snapshot";
// The default font pair (FONT_PAIRS in @alahillah/engine). P1-10 imports the snapshot theme's pair
// instead; the snapshot this renderer reads has no theme yet.
import "@alahillah/ui/fonts/alexandria-noto-kufi.css";
import "../globals.css";

// Root layout under the [locale] segment, so <html lang dir> follows the page's locale.
// There is no app/layout.tsx and no out/index.html: the router redirects "/" to a locale.
export const dynamicParams = false;

export function generateStaticParams() {
  const locales = publishedLocales(getSnapshot());
  if (locales.length === 0) {
    throw new Error("The site snapshot publishes no locale (each locale needs a home page).");
  }
  return locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html lang={locale} dir={directionOf(locale)}>
      <body className="bg-white text-slate-900">{children}</body>
    </html>
  );
}
