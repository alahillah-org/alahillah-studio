import type { Fields } from "@puckeditor/core";
import { textareaField, textField, variantField } from "../core/fields.ts";
import { HOURS_CONTACT_MAP_VARIANTS } from "./schema.ts";

export const hoursContactMapFields: Fields = {
  variant: variantField("Layout", HOURS_CONTACT_MAP_VARIANTS),
  heading: textField("Heading"),
  intro: textareaField("Intro"),
  location: {
    type: "object",
    label: "Map pin",
    objectFields: {
      lat: { type: "number", label: "Latitude", min: -90, max: 90, step: 0.0001 },
      lng: { type: "number", label: "Longitude", min: -180, max: 180, step: 0.0001 },
    },
  },
};
