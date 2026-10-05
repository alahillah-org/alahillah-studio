"use client";

import { directionOf, type Direction, type Locale } from "@alahillah/i18n";
import { Direction as RadixDirection } from "radix-ui";
import { createContext, useContext, useMemo, type ReactNode } from "react";

/**
 * The locale and text direction the UI kit renders in. Mount `UiLocaleProvider` at the app root,
 * next to `<html lang dir>`. It feeds Radix's DirectionProvider (Tabs, Select and menus read
 * their direction and arrow keys from it, never from `<html dir>`) and gives `dir`/`lang` to
 * content that portals out of the tree (dialogs, sheets, select lists).
 *
 * Replaces shadcn's generated `direction.tsx` (P1-03 research: its Radix wrapper mistypes `dir`).
 */
export type UiLocale = { locale: Locale; dir: Direction };

const UiLocaleContext = createContext<UiLocale | null>(null);

export function UiLocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const value = useMemo(() => ({ locale, dir: directionOf(locale) }), [locale]);
  return (
    <UiLocaleContext.Provider value={value}>
      <RadixDirection.DirectionProvider dir={value.dir}>
        {children}
      </RadixDirection.DirectionProvider>
    </UiLocaleContext.Provider>
  );
}

/** Throws without a provider: Radix would silently fall back to left-to-right. */
export function useUiLocale(): UiLocale {
  const value = useContext(UiLocaleContext);
  if (!value) throw new Error("UI kit components need a <UiLocaleProvider> above them.");
  return value;
}

/**
 * `dir` and `lang` for content rendered in a portal under `<body>`, where it can't inherit them
 * from the tree that opened it.
 */
export function usePortalLocaleProps(): { dir: Direction; lang: Locale } {
  const { locale, dir } = useUiLocale();
  return { dir, lang: locale };
}
