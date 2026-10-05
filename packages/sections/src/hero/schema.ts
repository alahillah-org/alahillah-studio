import { z } from "zod";
import { action } from "../core/action.tsx";
import { base, optionalText, photo, text, variant } from "../core/schema.ts";

export const HERO_VARIANTS = ["split", "background", "centered"] as const;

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
});
