"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { directionOf, type Locale } from "@alahillah/i18n";

const LocaleContext = createContext<Locale>("en");

export const LocaleProvider = LocaleContext.Provider;

export function useContentLocale(): Locale {
  return useContext(LocaleContext);
}

/**
 * `overrides.iframe` for Puck: gives the canvas the content locale's `lang`
 * and `dir`.
 *
 * - Puck's drag-and-drop reads the `dir` attribute of the nearest ancestor,
 *   so the wrapper element carries it (render-driven, no timing issues).
 * - Puck's CopyHostStyles copies the host page's <html> attributes into the
 *   iframe once at mount, after this effect has run, which would reset the
 *   canvas to the studio's `lang="en" dir="ltr"`. The observer re-applies ours.
 */
export function CanvasDocument({
  children,
  document,
}: {
  children: ReactNode;
  document?: Document | undefined;
}) {
  const locale = useContentLocale();
  const dir = directionOf(locale);
  useEffect(() => {
    if (!document) return;
    const root = document.documentElement;
    const apply = () => {
      if (root.getAttribute("lang") !== locale) root.setAttribute("lang", locale);
      if (root.getAttribute("dir") !== dir) root.setAttribute("dir", dir);
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(root, { attributes: true, attributeFilter: ["lang", "dir"] });
    return () => observer.disconnect();
  }, [document, locale, dir]);
  return (
    <div lang={locale} dir={dir}>
      {children}
    </div>
  );
}

const SetLocaleContext = createContext<(locale: Locale) => void>(() => undefined);

export const SetLocaleProvider = SetLocaleContext.Provider;

export function useSetContentLocale(): (locale: Locale) => void {
  return useContext(SetLocaleContext);
}
