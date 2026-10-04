// Layout assertions every page gets in EN and AR (plan §25 "RTL assertions").
import { directionOf, type Locale } from "@alahillah/i18n";
import { expect, type Frame, type Page } from "@playwright/test";

/** `<html lang dir>` matches the locale the page is shown in. */
export async function expectLangDir(page: Page, locale: Locale): Promise<void> {
  const html = page.locator("html");
  await expect(html, "html[lang]").toHaveAttribute("lang", locale);
  await expect(html, "html[dir]").toHaveAttribute("dir", directionOf(locale));
}

/**
 * Lists what makes the page scroll sideways or pushes content off screen.
 *
 * Two checks, because `scrollWidth` alone misses half of the cases:
 * - the document is wider than the viewport (`scrollWidth > clientWidth`; `clientWidth`, not
 *   `innerWidth`, which follows the content under mobile emulation);
 * - an element sticks out past either edge. Overflow towards the inline start (the left edge in
 *   LTR, the right edge in RTL) can't be scrolled to, so it never shows in `scrollWidth`.
 *
 * Content inside a box that clips or scrolls (`overflow-x` other than `visible`), fixed-position
 * layers and hidden elements are skipped: they don't widen the page. Only the outermost
 * offending element of each branch is reported.
 *
 * Pass a `Frame` to check a document inside an iframe, e.g. the editor canvas.
 */
export async function findHorizontalOverflow(target: Page | Frame): Promise<string[]> {
  await target.evaluate(async () => {
    await document.fonts.ready;
  });
  return target.evaluate(() => {
    const root = document.documentElement;
    const width = root.clientWidth;
    const problems: string[] = [];
    if (root.scrollWidth > width) {
      problems.push(`the page is ${root.scrollWidth}px wide in a ${width}px viewport`);
    }
    const name = (element: Element) => {
      const id = element.id ? `#${element.id}` : "";
      const classes =
        typeof element.className === "string"
          ? element.className.trim().split(/\s+/).filter(Boolean).slice(0, 3)
          : [];
      return `${element.tagName.toLowerCase()}${id}${classes.map((c) => `.${c}`).join("")}`;
    };
    const visit = (parent: Element) => {
      for (const element of parent.children) {
        const style = getComputedStyle(element);
        if (style.display === "none" || style.position === "fixed") continue;
        const box = element.getBoundingClientRect();
        const visible = style.visibility !== "hidden" && box.width > 0 && box.height > 0;
        if (visible && (box.left < -1 || box.right > width + 1)) {
          problems.push(
            `${name(element)} spans ${Math.round(box.left)}px to ${Math.round(box.right)}px`,
          );
          continue;
        }
        if (style.overflowX === "visible") visit(element);
      }
    };
    visit(document.body);
    return problems;
  });
}

export async function expectNoHorizontalOverflow(target: Page | Frame): Promise<void> {
  expect(await findHorizontalOverflow(target), "no horizontal overflow").toEqual([]);
}
