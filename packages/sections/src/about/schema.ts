import { z } from "zod";
import { base, itemId, optionalText, photo, text, variant } from "../core/schema.ts";

export const ABOUT_VARIANTS = ["text-image", "highlights"] as const;

export const aboutSchema = z.strictObject({
  ...base,
  variant: variant(ABOUT_VARIANTS),
  eyebrow: optionalText,
  heading: text,
  body: text,
  /** Shown by "text-image". */
  image: photo.optional(),
  /** Shown by "highlights" (up to four). */
  highlights: z
    .array(z.strictObject({ id: itemId, title: text, body: optionalText }))
    .max(4)
    .optional(),
});
