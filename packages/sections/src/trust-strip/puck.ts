import type { Fields } from "@puckeditor/core";
import {
  appearanceFields,
  iconField,
  newItemId,
  textField,
  variantField,
  yesNoField,
} from "../core/fields.ts";
import { TRUST_STRIP_VARIANTS } from "./schema.ts";

export const trustStripFields: Fields = {
  variant: variantField("Layout", TRUST_STRIP_VARIANTS),
  heading: textField("Heading (optional)"),
  items: {
    type: "array",
    label: "Facts",
    min: 2,
    max: 4,
    defaultItemProps: () => ({ id: newItemId() }),
    arrayFields: {
      icon: iconField("Icon"),
      value: textField("Figure or fact"),
      label: textField("Explanation"),
    },
    getItemSummary: (item, index) =>
      typeof item["value"] === "string" && item["value"]
        ? item["value"]
        : `Fact ${(index ?? 0) + 1}`,
  },
  sample: yesNoField("Sample figures (says so on the page)"),
  background: appearanceFields().background,
};
