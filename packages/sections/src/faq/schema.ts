import { z } from "zod";
import { base, itemId, optionalText, text, variant } from "../core/schema.ts";

export const FAQ_VARIANTS = ["accordion"] as const;

export const faqSchema = z.strictObject({
  ...base,
  variant: variant(FAQ_VARIANTS),
  heading: text,
  intro: optionalText,
  /** Opening one answer closes the others (native exclusive accordion where supported). */
  exclusive: z.boolean(),
  items: z
    .array(z.strictObject({ id: itemId, question: text, answer: text }))
    .min(1)
    .max(20),
});
