import { directionOf, intlLocale, isLocale, LOCALES } from "@alahillah/i18n";
import { UiLocaleProvider } from "@alahillah/ui/components/direction";
import { Toaster } from "@alahillah/ui/components/sonner";
import "@alahillah/ui/fonts/alexandria-noto-kufi.css";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { MESSAGES } from "../../../../../i18n/messages";
import { StrictIntl } from "../../../../../i18n/strict-intl";
import "../../../../globals.css";

// Root layout of the UI kit gallery: one real document per language, with its own <html lang dir>,
// so portalled dialogs, sheets and toasts render exactly as in a one-language page.
export const dynamicParams = false;

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

type Params = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getTranslations({ locale: intlLocale(locale), namespace: "studio.devUi" });
  return { title: t("documentTitle"), robots: { index: false, follow: false } };
}

export default async function GalleryLayout({
  children,
  params,
}: Params & { children: ReactNode }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html lang={locale} dir={directionOf(locale)}>
      <body className="min-h-screen antialiased">
        <NextIntlClientProvider
          locale={intlLocale(locale)}
          messages={MESSAGES[locale]}
          timeZone="Asia/Dubai"
        >
          <StrictIntl>
            <UiLocaleProvider locale={locale}>
              {children}
              <Toaster />
            </UiLocaleProvider>
          </StrictIntl>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
