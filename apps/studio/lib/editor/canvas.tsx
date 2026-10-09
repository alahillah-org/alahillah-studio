"use client";

// The editor canvas (P1-09): what the sections render with, and the iframe document's language,
// direction and theme. Sections never know they are in the editor except through `ctx.editing`.
import { directionOf, type Locale } from "@alahillah/i18n";
import type { SectionContext } from "@alahillah/sections";
import { createContext, useContext, useEffect, type ReactNode } from "react";

export type Canvas = {
  locale: Locale;
  /** The section context in the language being edited (profile, menu, live catalog). */
  ctx: SectionContext;
  /** The site's theme as CSS custom properties (colours, radius, font pair). */
  theme: Record<string, string>;
};

const CanvasContext = createContext<Canvas | null>(null);
export const CanvasProvider = CanvasContext.Provider;

export function useCanvas(): Canvas {
  const canvas = useContext(CanvasContext);
  if (!canvas) throw new Error("useCanvas outside the editor");
  return canvas;
}

/**
 * `overrides.iframe` for Puck (ADR-0010 condition 3, from the P0-01 spike): the canvas document gets
 * the edited language's `lang` and `dir` and the site's theme variables on its <html>.
 *
 * - Puck's drag and drop reads `dir` from the nearest ancestor, so the wrapper carries it too.
 * - Puck copies the host page's <html> attributes into the iframe once, after this effect, which
 *   would reset the canvas to the studio's `lang="en" dir="ltr"`. The observer puts ours back.
 * - The theme goes on <html> itself: the font stacks are computed on :root (typography.css).
 */
export function CanvasDocument({
  children,
  document,
}: {
  children: ReactNode;
  document?: Document | undefined;
}) {
  const { locale, theme } = useCanvas();
  const dir = directionOf(locale);
  useEffect(() => {
    if (!document) return;
    const root = document.documentElement;
    const apply = () => {
      if (root.getAttribute("lang") !== locale) root.setAttribute("lang", locale);
      if (root.getAttribute("dir") !== dir) root.setAttribute("dir", dir);
      for (const [name, value] of Object.entries(theme)) {
        if (root.style.getPropertyValue(name) !== value) root.style.setProperty(name, value);
      }
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(root, { attributes: true, attributeFilter: ["lang", "dir", "style"] });
    return () => observer.disconnect();
  }, [document, locale, dir, theme]);
  return (
    <div lang={locale} dir={dir} data-testid="canvas-root" className="bg-white">
      {children}
    </div>
  );
}
