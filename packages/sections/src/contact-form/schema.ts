import { z } from "zod";
import { base, optionalText, text, variant } from "../core/schema.ts";

export const CONTACT_FORM_VARIANTS = ["standard"] as const;

export const contactFormSchema = z.strictObject({
  ...base,
  variant: variant(CONTACT_FORM_VARIANTS),
  heading: text,
  intro: optionalText,
});
