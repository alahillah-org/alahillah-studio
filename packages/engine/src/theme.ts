// Theme tokens (plan §15.2: approved presets for colours, font pair, radius; no free CSS).
import { z } from "zod";
import { contrastRatio, mix, onColor } from "./contrast.ts";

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

/*
 * Optional tokens (P1-19, plan §15.2: button style and spacing density, plus a shadow level). They
 * are closed enums, and each one emits its CSS variables only when a site sets it: unset, a site's
 * snapshot stays byte-identical, and sections fall back to the values they used before these tokens
 * existed (`var(--token, fallback)` classes in `@alahillah/sections` core/ui.tsx) (ADR-0009: a minor change, no tokenSchemaVersion bump).
 */

/**
 * Button corners: "solid" follows the theme radius (today's look), or always pill or square.
 * "bubble" is a pill with its bottom-end corner square, like a chat bubble: `--btn-bubble` comes
 * from `@alahillah/ui/fonts/typography.css`, which flips the square corner on right-to-left pages.
 */
export const BUTTON_STYLES = {
  solid: "var(--radius)",
  pill: "9999px",
  square: "0",
  bubble: "var(--btn-bubble, 9999px)",
} as const;
export type ButtonStyle = keyof typeof BUTTON_STYLES;

/** Vertical space around sections, on phones and from the `sm` breakpoint up. */
export const DENSITIES = {
  compact: { phone: "2.5rem", wide: "3.5rem" },
  comfortable: { phone: "3.5rem", wide: "5rem" },
  airy: { phone: "5rem", wide: "7rem" },
} as const;
export type Density = keyof typeof DENSITIES;

/** Card elevation. "soft" is the shadow cards had before this token (Tailwind's shadow-sm). */
export const SHADOWS = {
  none: "none",
  soft: "0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)",
  raised: "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)",
} as const;
export type Shadow = keyof typeof SHADOWS;

const HEX = /^#[0-9A-Fa-f]{6}$/;
const color = z.string().regex(HEX, "a #RRGGBB colour");

/** AA for normal text (WCAG 1.4.3). */
export const MIN_TEXT_CONTRAST = 4.5;

/** The tinted section background: 6% of the primary colour in white (sections' "tint" tone). */
export const TINT_WEIGHT = 0.06;

/**
 * Sections put the primary colour as text on white and on the tinted background, and text on
 * primary and accent fills (white or dark, whichever contrasts more). Every pair must reach AA.
 */
export function themeContrastProblems(values: { primary: string; accent: string }): string[] {
  const problems: string[] = [];
  const tint = mix(values.primary, "#FFFFFF", TINT_WEIGHT);
  if (
    Math.min(contrastRatio(values.primary, "#FFFFFF"), contrastRatio(values.primary, tint)) <
    MIN_TEXT_CONTRAST
  ) {
    problems.push(`primary: must contrast ${MIN_TEXT_CONTRAST}:1 as text on white and on its tint`);
  }
  if (contrastRatio(values.accent, onColor(values.accent)) < MIN_TEXT_CONTRAST) {
    problems.push(`accent: no text colour reaches ${MIN_TEXT_CONTRAST}:1 on it`);
  }
  return problems;
}

/** A section's decorative mark (a large, faint picture behind the text) is drawn at this opacity. */
export const MARK_OPACITY = 0.1;

/**
 * The lowest contrast the text on a primary-colour section keeps over a mark of any colour: the
 * mark is an uploaded picture, so the worst cases are white and black at MARK_OPACITY.
 */
export function markTextContrast(primary: string): number {
  const text = onColor(primary);
  return Math.min(
    contrastRatio(text, mix("#FFFFFF", primary, MARK_OPACITY)),
    contrastRatio(text, mix("#000000", primary, MARK_OPACITY)),
  );
}

export const themeValues = z
  .strictObject({
    primary: color,
    accent: color,
    fontPair: z.enum(FONT_PAIR_IDS),
    radius: z.enum(Object.keys(RADII) as [Radius, ...Radius[]]),
    buttonStyle: z
      .enum(Object.keys(BUTTON_STYLES) as [ButtonStyle, ...ButtonStyle[]])
      .exactOptional(),
    density: z.enum(Object.keys(DENSITIES) as [Density, ...Density[]]).exactOptional(),
    shadow: z.enum(Object.keys(SHADOWS) as [Shadow, ...Shadow[]]).exactOptional(),
  })
  .superRefine((values, ctx) => {
    // An invalid colour is already reported by its own field check.
    if (!HEX.test(values.primary) || !HEX.test(values.accent)) return;
    for (const problem of themeContrastProblems(values)) {
      const [path = "", message = problem] = problem.split(": ");
      ctx.addIssue({ code: "custom", path: [path], message });
    }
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
  // Al Ahillah's own palette (P1-18): night navy and crescent gold.
  alahillah: { primary: "#14294B", accent: "#C99A2E", fontPair: "cairo", radius: "rounded" },
  // Al Ahillah's brand identity (2026-10-14, docs/brand): electric indigo with a lilac accent.
  // Appended, not edited in place: existing presets never change (P1-18).
  "alahillah-indigo": {
    primary: "#3D2BFF",
    accent: "#DCD8FF",
    fontPair: "readex-pro",
    radius: "rounded",
    buttonStyle: "bubble",
  },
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
    // Text on the theme's fills, chosen for contrast (white or dark).
    "--color-on-primary": onColor(values.primary),
    "--color-on-accent": onColor(values.accent),
    "--radius": RADII[values.radius],
    "--font-pair": values.fontPair,
    ...fontPairCssVariables(values.fontPair),
    // Optional tokens: only when set (see BUTTON_STYLES), so older snapshots keep their bytes.
    ...(values.buttonStyle ? { "--btn-radius": BUTTON_STYLES[values.buttonStyle] } : {}),
    ...(values.density
      ? {
          "--section-py": DENSITIES[values.density].phone,
          "--section-py-sm": DENSITIES[values.density].wide,
        }
      : {}),
    ...(values.shadow ? { "--card-shadow": SHADOWS[values.shadow] } : {}),
  };
}
