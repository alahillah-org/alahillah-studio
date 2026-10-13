import { z } from "zod";
import { ICON_NAMES } from "../core/icon-names.ts";
import { appearance, base, itemId, optionalText, photo, text, variant } from "../core/schema.ts";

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
    .array(
      z.strictObject({
        id: itemId,
        title: text,
        body: optionalText,
        /** P1-19: an icon in place of the accent bar. */
        icon: z.enum(ICON_NAMES).optional(),
      }),
    )
    .max(4)
    .optional(),
  /** P1-19: number the highlights (1, 2, 3…), for steps. */
  numbered: z.boolean().optional(),
  ...appearance,
});
