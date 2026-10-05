// WCAG 2.x contrast (plan §24: theme presets are pre-checked for AA). Pure, for #RRGGBB colours.

/** Text colours a theme puts on its own fills: whichever of the two contrasts more. */
export const ON_LIGHT = "#0F172A";
export const ON_DARK = "#FFFFFF";

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Relative luminance of a #RRGGBB colour (WCAG 2.x definition). */
export function relativeLuminance(hex: string): number {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) throw new Error(`Not a #RRGGBB colour: ${hex}`);
  const [r, g, b] = match.slice(1).map((part) => channel(Number.parseInt(part, 16)));
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

/** Contrast ratio between two colours, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

/**
 * `weight` of `hex` mixed into `base`, per sRGB channel. Sections tint backgrounds with CSS
 * color-mix in oklab; at the small weights used (6%) the sRGB mix is within rounding of it.
 */
export function mix(hex: string, base: string, weight: number): string {
  const channels = (value: string) =>
    [1, 3, 5].map((start) => Number.parseInt(value.slice(start, start + 2), 16));
  const [a, b] = [channels(hex), channels(base)];
  return `#${a
    .map((channel, index) => Math.round(weight * channel + (1 - weight) * (b[index] ?? 0)))
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")}`;
}

/** The text colour to put on a background: dark or white, whichever contrasts more. */
export function onColor(background: string): string {
  return contrastRatio(background, ON_LIGHT) >= contrastRatio(background, ON_DARK)
    ? ON_LIGHT
    : ON_DARK;
}
