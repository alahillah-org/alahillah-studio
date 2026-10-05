"use client";

import { NextIntlClientProvider, useLocale } from "next-intl";
import type { ReactNode } from "react";

/**
 * Client Components don't inherit `onError` from i18n/request.ts, so without this a missing
 * message would render its key. Wrap client trees in it, inside a NextIntlClientProvider that has
 * the messages. `locale` must be passed again (research note: without it every page throws).
 */
export function StrictIntl({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider
      locale={useLocale()}
      onError={(error) => {
        throw error;
      }}
    >
      {children}
    </NextIntlClientProvider>
  );
}
