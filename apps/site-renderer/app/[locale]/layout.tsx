import { directionOf, isLocale } from "@alahillah/i18n";
import { notFound } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";
import { preload } from "react-dom";
import fontFiles from "@site/font-preload";
import { publishedLocales } from "../../lib/routes";
import { getBuild } from "../../lib/snapshot";
// The snapshot theme's font pair (aliased in next.config.ts), then the font stacks.
import "@site/fonts.css";
import "../globals.css";

// Root layout under the [locale] segment, so <html lang dir> follows the page's locale.
// There is no app/layout.tsx and no out/index.html: the router redirects "/" to a locale.
export const dynamicParams = false;

export function generateStaticParams() {
  return publishedLocales(getBuild().snapshot).map((locale) => ({ locale }));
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
  // The faces this language's first paint needs, fetched with the CSS instead of after it.
  for (const href of fontFiles[locale]) {
    preload(href, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  }
  // The theme's colours, radius and font names (validated against the theme values).
  const theme = getBuild().snapshot.site.theme.cssVariables as CSSProperties;
  return (
    <html lang={locale} dir={directionOf(locale)} style={theme}>
      <head>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      </head>
      <body className="bg-white text-slate-900 antialiased">{children}</body>
    </html>
  );
}
