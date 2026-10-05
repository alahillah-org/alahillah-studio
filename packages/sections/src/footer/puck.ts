import type { Fields } from "@puckeditor/core";
import { textareaField, variantField } from "../core/fields.ts";
import { FOOTER_VARIANTS } from "./schema.ts";

export const footerFields: Fields = {
  variant: variantField("Layout", FOOTER_VARIANTS),
  tagline: textareaField("Tagline"),
};
