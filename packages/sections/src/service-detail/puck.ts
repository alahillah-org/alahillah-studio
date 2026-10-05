import type { Fields } from "@puckeditor/core";
import { actionField, variantField } from "../core/fields.ts";
import { SERVICE_DETAIL_VARIANTS } from "./schema.ts";

export const serviceDetailFields: Fields = {
  variant: variantField("Layout", SERVICE_DETAIL_VARIANTS),
  showPrice: {
    type: "radio",
    label: "Show price",
    options: [
      { label: "Yes", value: true },
      { label: "No", value: false },
    ],
  },
  action: actionField("Button"),
};
