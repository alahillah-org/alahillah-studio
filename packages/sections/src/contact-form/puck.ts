import type { Fields } from "@puckeditor/core";
import { textareaField, textField, variantField } from "../core/fields.ts";
import { CONTACT_FORM_VARIANTS } from "./schema.ts";

export const contactFormFields: Fields = {
  variant: variantField("Layout", CONTACT_FORM_VARIANTS),
  heading: textField("Heading"),
  intro: textareaField("Intro"),
};
