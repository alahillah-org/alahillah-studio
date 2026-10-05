import { z } from "zod";
import { base, itemId, optionalText, photo, text, variant } from "../core/schema.ts";

export const GALLERY_VARIANTS = ["grid", "carousel"] as const;

export const gallerySchema = z.strictObject({
  ...base,
  variant: variant(GALLERY_VARIANTS),
  heading: text,
  intro: optionalText,
  items: z
    .array(z.strictObject({ id: itemId, photo, caption: optionalText }))
    .min(1)
    .max(24),
});
