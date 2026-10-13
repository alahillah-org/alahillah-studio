import { z } from "zod";
import { ICON_NAMES } from "../core/icon-names.ts";
import { appearance, base, itemId, optionalText, text, variant } from "../core/schema.ts";

export const TRUST_STRIP_VARIANTS = ["row", "cards"] as const;

/**
 * A strip of short facts that build trust (P1-19): "4.9 out of 5", "Same-day visits", "Own
 * equipment". Only claims the business can back; demos mark theirs as samples.
 */
export const trustStripSchema = z.strictObject({
  ...base,
  variant: variant(TRUST_STRIP_VARIANTS),
  heading: optionalText,
  items: z
    .array(
      z.strictObject({
        id: itemId,
        /** The headline: a figure or a short fact ("10+ years", "Same day"). */
        value: text,
        label: optionalText,
        icon: z.enum(ICON_NAMES).optional(),
      }),
    )
    .min(2)
    .max(4),
  /** The figures are samples (a demo or template), and the section says so. */
  sample: z.boolean().optional(),
  background: appearance.background,
});
