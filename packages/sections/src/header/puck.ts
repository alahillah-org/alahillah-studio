import type { Fields } from "@puckeditor/core";
import { actionField, photoField, variantField } from "../core/fields.ts";
import { HEADER_VARIANTS } from "./schema.ts";

export const headerFields: Fields = {
  variant: variantField("Layout", HEADER_VARIANTS),
  logo: photoField("Logo"),
  action: actionField("Button"),
};
