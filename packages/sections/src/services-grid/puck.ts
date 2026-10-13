import type { Fields } from "@puckeditor/core";
import {
  actionField,
  appearanceFields,
  textareaField,
  textField,
  variantField,
} from "../core/fields.ts";
import { SERVICES_GRID_VARIANTS } from "./schema.ts";

export const servicesGridFields: Fields = {
  variant: variantField("Layout", SERVICES_GRID_VARIANTS),
  heading: textField("Heading"),
  intro: textareaField("Intro"),
  // A custom picker (all / featured / a category from Supabase) comes with the editor (P1-09).
  source: {
    type: "select",
    label: "Services to show",
    options: [
      { label: "All services", value: "all" },
      { label: "Featured services", value: "featured" },
    ],
  },
  limit: { type: "number", label: "At most", min: 1, max: 24 },
  showPrices: {
    type: "radio",
    label: "Show prices",
    options: [
      { label: "Yes", value: true },
      { label: "No", value: false },
    ],
  },
  action: actionField("Button"),
  ...appearanceFields(),
};
