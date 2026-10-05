import type { Fields } from "@puckeditor/core";
import { newItemId, photoField, textareaField, textField, variantField } from "../core/fields.ts";
import { GALLERY_VARIANTS } from "./schema.ts";

export const galleryFields: Fields = {
  variant: variantField("Layout", GALLERY_VARIANTS),
  heading: textField("Heading"),
  intro: textareaField("Intro"),
  items: {
    type: "array",
    label: "Photos",
    min: 1,
    max: 24,
    defaultItemProps: () => ({ id: newItemId() }),
    arrayFields: { photo: photoField("Photo"), caption: textField("Caption") },
    getItemSummary: (_item, index) => `Photo ${(index ?? 0) + 1}`,
  },
};
