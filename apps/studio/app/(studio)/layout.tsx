import { UiLocaleProvider } from "@alahillah/ui/components/direction";
import { Toaster } from "@alahillah/ui/components/sonner";
import "@alahillah/ui/fonts/alexandria-noto-kufi.css";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { MESSAGES } from "../../i18n/messages";
import { StrictIntl } from "../../i18n/strict-intl";
import "../globals.css";

// Root layout of the studio's own screens, which stay in English (plan §15.4). The UI kit
// gallery's Arabic pages have their own root layout in app/(gallery).
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("studio.home");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" dir="ltr">
      <body className="min-h-screen antialiased">
        <NextIntlClientProvider messages={MESSAGES.en}>
          <StrictIntl>
            <UiLocaleProvider locale="en">
              {children}
              <Toaster />
            </UiLocaleProvider>
          </StrictIntl>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
