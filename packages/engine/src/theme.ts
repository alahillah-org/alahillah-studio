// Theme tokens (plan §15.2: approved presets for colours, font pair, radius; no free CSS).
import { z } from "zod";

export const TOKEN_SCHEMA_VERSION = 1;

/** One self-hosted font family (Fontsource, plan §22). `family` is the exact name its CSS declares. */
export type FontFamily = {
  readonly family: string;
  /** npm package that ships the files; pinned in the pnpm catalog. */
  readonly package: `@fontsource-variable/${string}` | `@fontsource/${string}`;
  /** Inclusive weight range the pair provides (variable axis, or the static weights imported). */
  readonly weights: readonly [min: number, max: number];
};

export type FontPairDefinition = {
  readonly latin: { readonly body: FontFamily; readonly heading: FontFamily };
  readonly arabic: { readonly body: FontFamily; readonly heading: FontFamily };
  /** Text size multiplier on Arabic pages (plan §22: Arabic about 10–15% larger; tuned by eye). */
  readonly arabicScale: number;
};

const INTER = {
  family: "Inter Variable",
  package: "@fontsource-variable/inter",
  weights: [100, 900],
} as const satisfies FontFamily;
const ALEXANDRIA = {
  family: "Alexandria Variable",
  package: "@fontsource-variable/alexandria",
  weights: [100, 900],
} as const satisfies FontFamily;
const NOTO_KUFI_ARABIC = {
  family: "Noto Kufi Arabic Variable",
  package: "@fontsource-variable/noto-kufi-arabic",
  weights: [100, 900],
} as const satisfies FontFamily;
// Static only (no variable build exists); its Latin glyphs are IBM Plex Sans (P1-03 fonts note).
const IBM_PLEX_SANS_ARABIC = {
  family: "IBM Plex Sans Arabic",
  package: "@fontsource/ibm-plex-sans-arabic",
  weights: [400, 700],
} as const satisfies FontFamily;
const CAIRO = {
  family: "Cairo Variable",
  package: "@fontsource-variable/cairo",
  weights: [200, 900],
} as const satisfies FontFamily;
const READEX_PRO = {
  family: "Readex Pro Variable",
  package: "@fontsource-variable/readex-pro",
  weights: [200, 700],
} as const satisfies FontFamily;

/**
 * The `fontPairs` registry: the approved pairs (plan §22; no free font choice). Ids are stored in
 * site files, so they are append-only, and a pair's families and scale are frozen once a site uses
 * it: changing them would restyle delivered sites on their next rebuild (CLAUDE.md rule 2). Add a
 * new id instead (theme.test.ts locks every pair). Each pair has a CSS file,
 * `@alahillah/ui/fonts/<id>.css`, that self-hosts its families; a test in packages/ui keeps the two
 * in step.
 */
export const FONT_PAIRS = {
  // UAE Design System 2.0: Alexandria for Arabic headings, Noto Kufi Arabic for Arabic body text.
  "alexandria-noto-kufi": {
    latin: { body: INTER, heading: INTER },
    arabic: { body: NOTO_KUFI_ARABIC, heading: ALEXANDRIA },
    arabicScale: 1.1,
  },
  "ibm-plex": {
    latin: { body: IBM_PLEX_SANS_ARABIC, heading: IBM_PLEX_SANS_ARABIC },
    arabic: { body: IBM_PLEX_SANS_ARABIC, heading: IBM_PLEX_SANS_ARABIC },
    arabicScale: 1.1,
  },
  cairo: {
    latin: { body: CAIRO, heading: CAIRO },
    arabic: { body: CAIRO, heading: CAIRO },
    arabicScale: 1.1,
  },
  "readex-pro": {
    latin: { body: READEX_PRO, heading: READEX_PRO },
    arabic: { body: READEX_PRO, heading: READEX_PRO },
    arabicScale: 1.1,
  },
} as const satisfies Record<string, FontPairDefinition>;
export type FontPair = keyof typeof FONT_PAIRS;
export const FONT_PAIR_IDS = Object.keys(FONT_PAIRS) as [FontPair, ...FontPair[]];

/**
 * The custom properties that name a pair's families. `@alahillah/ui/fonts/typography.css` builds
 * the font stacks from them: Latin first on English pages, Arabic first on Arabic pages.
 */
export function fontPairCssVariables(pair: FontPair): Record<string, string> {
  const { latin, arabic, arabicScale } = FONT_PAIRS[pair];
  return {
    "--font-latin-body": `"${latin.body.family}"`,
    "--font-latin-heading": `"${latin.heading.family}"`,
    "--font-arabic-body": `"${arabic.body.family}"`,
    "--font-arabic-heading": `"${arabic.heading.family}"`,
    "--text-scale-ar": String(arabicScale),
  };
}

export const RADII = { sharp: "0", rounded: "0.5rem", pill: "9999px" } as const;
export type Radius = keyof typeof RADII;

const color = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "a #RRGGBB colour");

export const themeValues = z.strictObject({
  primary: color,
  accent: color,
  fontPair: z.enum(FONT_PAIR_IDS),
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
  return {
    "--color-primary": values.primary,
    "--color-accent": values.accent,
    "--radius": RADII[values.radius],
    "--font-pair": values.fontPair,
    ...fontPairCssVariables(values.fontPair),
  };
}
