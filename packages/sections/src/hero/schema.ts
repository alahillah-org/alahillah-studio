import { z } from "zod";
import { action, base, optionalText, photo, text, variant } from "../core/schema.ts";

export const HERO_VARIANTS = ["split", "background", "centered"] as const;

/**
 * Optional backgrounds (a minor change): unset keeps each layout's own (tint or white). Hero's own
 * set: the shared card-section `background` (plain, tint, gradient) has no "primary".
 */
export const HERO_BACKGROUNDS = ["primary"] as const;

export const heroSchema = z.strictObject({
  ...base,
  variant: variant(HERO_VARIANTS),
  eyebrow: optionalText,
  title: text,
  subtitle: optionalText,
  /** Not shown by the "centered" variant. */
  image: photo.optional(),
  primaryAction: action.optional(),
  secondaryAction: action.optional(),
  /** "primary": the theme's main colour behind light text. Not used by the "background" layout. */
  background: z.enum(HERO_BACKGROUNDS).optional(),
  /**
   * A decorative picture (a brand symbol on a transparent ground) drawn large and faint behind the
   * text, off the end edge. Only on a "primary" background; the Checks panel guards its contrast.
   */
  mark: photo.optional(),
});
