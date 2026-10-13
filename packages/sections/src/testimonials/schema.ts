import { z } from "zod";
import { appearance, base, itemId, optionalText, text, variant } from "../core/schema.ts";

export const TESTIMONIALS_VARIANTS = ["cards"] as const;

export const testimonialsSchema = z.strictObject({
  ...base,
  variant: variant(TESTIMONIALS_VARIANTS),
  heading: text,
  items: z
    .array(
      z.strictObject({
        id: itemId,
        quote: text,
        author: text,
        detail: optionalText,
        rating: z.number().int().min(1).max(5).optional(),
      }),
    )
    .min(1)
    .max(6),
  /**
   * P1-19: the reviews are samples (a demo or template), and the section says so. Never shown as
   * real reviews: honest claims only.
   */
  sample: z.boolean().optional(),
  ...appearance,
});
