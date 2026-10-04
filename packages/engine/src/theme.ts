// Theme tokens (plan §15.2: approved presets for colours, font pair, radius; no free CSS).
import { z } from "zod";

export const TOKEN_SCHEMA_VERSION = 1;

/**
 * Approved Latin + Arabic font pairs (research G6). Each maps to the font families the renderer
 * self-hosts (P1-10). Free font choice is not offered.
 */
export const FONT_PAIRS = {
  "alexandria-noto-kufi": { latin: "Alexandria", arabic: "Noto Kufi Arabic" },
  "ibm-plex": { latin: "IBM Plex Sans", arabic: "IBM Plex Sans Arabic" },
  cairo: { latin: "Cairo", arabic: "Cairo" },
} as const;
export type FontPair = keyof typeof FONT_PAIRS;

export const RADII = { sharp: "0", rounded: "0.5rem", pill: "9999px" } as const;
export type Radius = keyof typeof RADII;

const color = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "a #RRGGBB colour");

export const themeValues = z.strictObject({
  primary: color,
  accent: color,
  fontPair: z.enum(Object.keys(FONT_PAIRS) as [FontPair, ...FontPair[]]),
  radius: z.enum(Object.keys(RADII) as [Radius, ...Radius[]]),
});
export type ThemeValues = z.infer<typeof themeValues>;

/**
 * Starter presets. The colours are placeholders until brand-approved palettes exist; changing a
 * preset never changes a site, because a site stores its own copy of the values.
 */
export const THEME_PRESETS = {
  "fresh-blue": {
    primary: "#173B57",
    accent: "#D5A021",
    fontPair: "alexandria-noto-kufi",
    radius: "rounded",
  },
  "warm-sand": { primary: "#5B3A29", accent: "#C8873A", fontPair: "ibm-plex", radius: "rounded" },
  forest: { primary: "#1E4D3A", accent: "#9BBF4D", fontPair: "cairo", radius: "sharp" },
} as const satisfies Record<string, ThemeValues>;
export type ThemePreset = keyof typeof THEME_PRESETS;

export const theme = z.strictObject({
  tokenSchemaVersion: z.literal(TOKEN_SCHEMA_VERSION),
  preset: z.enum(Object.keys(THEME_PRESETS) as [ThemePreset, ...ThemePreset[]]),
  values: themeValues,
});
export type Theme = z.infer<typeof theme>;

/** CSS custom properties for a theme, in a fixed order (stable output). */
export function themeToCssVariables(values: ThemeValues): Record<string, string> {
  const fonts = FONT_PAIRS[values.fontPair];
  return {
    "--color-primary": values.primary,
    "--color-accent": values.accent,
    "--radius": RADII[values.radius],
    "--font-pair": values.fontPair,
    "--font-latin": `"${fonts.latin}"`,
    "--font-arabic": `"${fonts.arabic}"`,
  };
}
