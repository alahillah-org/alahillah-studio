import { z } from "zod";
import { base, optionalText, variant } from "../core/schema.ts";

export const FOOTER_VARIANTS = ["simple", "columns"] as const;

export const footerSchema = z.strictObject({
  ...base,
  variant: variant(FOOTER_VARIANTS),
  tagline: optionalText,
});
