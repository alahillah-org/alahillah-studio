import type { Fields } from "@puckeditor/core";
import { newItemId, photoField, textareaField, textField, variantField } from "../core/fields.ts";
import { ABOUT_VARIANTS } from "./schema.ts";

export const aboutFields: Fields = {
  variant: variantField("Layout", ABOUT_VARIANTS),
  eyebrow: textField("Eyebrow"),
  heading: textField("Heading"),
  body: textareaField("Text"),
  image: photoField("Image"),
  highlights: {
    type: "array",
    label: "Highlights",
    max: 4,
    defaultItemProps: () => ({ id: newItemId() }),
    arrayFields: { title: textField("Title"), body: textareaField("Text") },
    getItemSummary: (item, index) =>
      typeof item["title"] === "string" && item["title"]
        ? item["title"]
        : `Highlight ${(index ?? 0) + 1}`,
  },
};
