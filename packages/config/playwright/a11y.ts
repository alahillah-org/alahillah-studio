// Accessibility checks for browser tests (P1-03; docs/research/2026-10-04-P1-03-a11y-testing.md).
//
// - expectAccessible: axe-core scan for WCAG 2.0–2.2 A/AA rules (names, labels, ARIA, lang,
//   target size, contrast). axe never checks keyboard use or focus visibility.
// - expectVisibleFocus: the focused element matches :focus-visible and draws an outline or a ring.
//
// axe's colour-contrast rule silently skips most Arabic text (its icon-ligature heuristic), so
// Arabic projects must disable it explicitly and cover contrast in English and with theme tokens.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

export const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] as const;

/**
 * Waits for running finite CSS animations and transitions, e.g. a sheet sliding in. Infinite ones
 * (spinners) never finish, so they are skipped. Read boxes, scan or compare only after this.
 */
export async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const finite = document
      .getAnimations()
      .filter((animation) =>
        Number.isFinite(animation.effect?.getComputedTiming().endTime ?? Infinity),
      );
    await Promise.all(finite.map((animation) => animation.finished.catch(() => undefined)));
  });
}

export type AccessibleOptions = {
  /** Scan only these subtrees, e.g. `['[role="listbox"]']` for an open select. */
  include?: string[];
  /** Rules to skip. Say why at the call site. */
  disableRules?: string[];
};

/** No axe violations, and no "needs review" colour-contrast result. */
export async function expectAccessible(page: Page, options: AccessibleOptions = {}): Promise<void> {
  await settle(page);
  let builder = new AxeBuilder({ page }).withTags([...WCAG_TAGS]);
  for (const selector of options.include ?? []) builder = builder.include(selector);
  if (options.disableRules?.length) builder = builder.disableRules(options.disableRules);
  const results = await builder.analyze();
  await test.info().attach("axe-results.json", {
    body: JSON.stringify(results, null, 2),
    contentType: "application/json",
  });
  // Rule, impact and targets only: HTML snippets change for unrelated reasons.
  const fingerprint = (list: typeof results.violations) =>
    list.map((rule) => ({
      rule: rule.id,
      impact: rule.impact,
      targets: rule.nodes.map((node) => node.target.join(" ")),
    }));
  expect(fingerprint(results.violations), "axe violations").toEqual([]);
  // Contrast axe couldn't decide fails too (a half-faded overlay, an unreadable colour), except
  // where only the geometry stopped it: text clipped by a scroll container, or a box that
  // overlaps others (P1-03: a dialog's description, table cells scrolled out of view).
  const undecided = results.incomplete
    .filter((rule) => rule.id === "color-contrast")
    .map((rule) => ({
      ...rule,
      nodes: rule.nodes.filter(
        (node) => !node.any.some((check) => GEOMETRY_ONLY.has(messageKey(check.data))),
      ),
    }))
    .filter((rule) => rule.nodes.length > 0);
  expect(fingerprint(undecided), "axe colour-contrast results that need review").toEqual([]);
}

const GEOMETRY_ONLY = new Set(["elmPartiallyObscured", "elmPartiallyObscuring", "outsideViewport"]);

function messageKey(data: unknown): string {
  return data !== null && typeof data === "object" && "messageKey" in data
    ? String(data.messageKey)
    : "";
}

/**
 * The element has keyboard focus, matches :focus-visible and draws a visible indicator: an
 * outline, or a box-shadow ring (Tailwind `ring-*`: no offset, no blur, some spread). Move focus
 * with the keyboard (`page.keyboard.press("Tab")`), not `locator.focus()`.
 */
export async function expectVisibleFocus(locator: Locator): Promise<void> {
  await expect(locator).toBeFocused();
  const found = await locator.evaluate(async (element) => {
    await Promise.all(
      element
        .getAnimations()
        .filter((animation) =>
          Number.isFinite(animation.effect?.getComputedTiming().endTime ?? Infinity),
        )
        .map((animation) => animation.finished.catch(() => undefined)),
    );
    // Any CSS colour (oklch, oklab, color-mix, rgb) to its alpha, through a canvas.
    const context = document.createElement("canvas").getContext("2d", {
      willReadFrequently: true,
    });
    if (!context) throw new Error("no 2d canvas context");
    const alpha = (color: string): number => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return context.getImageData(0, 0, 1, 1).data[3] ?? 0;
    };
    // Split a box-shadow list on commas outside parentheses.
    const layers = (value: string): string[] => {
      const out: string[] = [];
      let depth = 0;
      let start = 0;
      for (let i = 0; i < value.length; i++) {
        const char = value[i];
        if (char === "(") depth++;
        else if (char === ")") depth--;
        else if (char === "," && depth === 0) {
          out.push(value.slice(start, i).trim());
          start = i + 1;
        }
      }
      out.push(value.slice(start).trim());
      return out.filter((layer) => layer && layer !== "none");
    };
    const style = getComputedStyle(element);
    const outline =
      !["none", "hidden"].includes(style.outlineStyle) &&
      parseFloat(style.outlineWidth) > 0 &&
      alpha(style.outlineColor) > 0;
    const ring = layers(style.boxShadow).some((layer) => {
      if (layer.includes("inset")) return false;
      // Computed shadows start with the colour, e.g. "oklab(0.2 0 0 / 0.5) 0px 0px 0px 3px".
      const colorEnd = layer.startsWith("rgb") || layer.includes("(") ? layer.indexOf(")") + 1 : 0;
      const [x = 0, y = 0, blur = 0, spread = 0] = layer
        .slice(colorEnd)
        .trim()
        .split(/\s+/)
        .map(parseFloat);
      return alpha(layer.slice(0, colorEnd)) > 0 && x === 0 && y === 0 && blur === 0 && spread > 0;
    });
    return { focusVisible: element.matches(":focus-visible"), drawn: outline || ring };
  });
  expect(found.focusVisible, "the focused element matches :focus-visible").toBe(true);
  expect(found.drawn, "the focused element draws an outline or a ring").toBe(true);
}
