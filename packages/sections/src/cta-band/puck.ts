import type { Fields } from "@puckeditor/core";
import { actionField, textareaField, textField, variantField } from "../core/fields.ts";
import { CTA_BAND_VARIANTS } from "./schema.ts";

export const ctaBandFields: Fields = {
  variant: variantField("Style", CTA_BAND_VARIANTS),
  heading: textField("Heading"),
  body: textareaField("Text"),
  primaryAction: actionField("Main button"),
  secondaryAction: actionField("Second button"),
};
