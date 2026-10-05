import { z } from "zod";
import { action } from "../core/action.tsx";
import { base, optionalText, text, variant } from "../core/schema.ts";

export const CTA_BAND_VARIANTS = ["primary", "tint"] as const;

export const ctaBandSchema = z.strictObject({
  ...base,
  variant: variant(CTA_BAND_VARIANTS),
  heading: text,
  body: optionalText,
  primaryAction: action.optional(),
  secondaryAction: action.optional(),
});
