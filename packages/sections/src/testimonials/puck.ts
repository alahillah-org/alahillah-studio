import type { Fields } from "@puckeditor/core";
import {
  appearanceFields,
  newItemId,
  textareaField,
  textField,
  variantField,
  yesNoField,
} from "../core/fields.ts";
import { TESTIMONIALS_VARIANTS } from "./schema.ts";

export const testimonialsFields: Fields = {
  variant: variantField("Layout", TESTIMONIALS_VARIANTS),
  heading: textField("Heading"),
  items: {
    type: "array",
    label: "Testimonials",
    min: 1,
    max: 6,
    defaultItemProps: () => ({ id: newItemId() }),
    arrayFields: {
      quote: textareaField("Quote"),
      author: textField("Name"),
      detail: textField("Detail (e.g. area)"),
      rating: { type: "number", label: "Stars (1–5)", min: 1, max: 5, step: 1 },
    },
    getItemSummary: (item, index) =>
      typeof item["author"] === "string" && item["author"]
        ? item["author"]
        : `Testimonial ${(index ?? 0) + 1}`,
  },
  sample: yesNoField("Sample reviews (says so on the page)"),
  ...appearanceFields(),
};
