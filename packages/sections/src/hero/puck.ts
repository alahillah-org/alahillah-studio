import type { Fields } from "@puckeditor/core";
import {
  actionField,
  optionalSelect,
  photoField,
  textareaField,
  textField,
  variantField,
} from "../core/fields.ts";
import { HERO_BACKGROUNDS, HERO_VARIANTS } from "./schema.ts";

export const heroFields: Fields = {
  variant: variantField("Layout", HERO_VARIANTS),
  eyebrow: textField("Eyebrow"),
  title: textField("Title"),
  subtitle: textareaField("Subtitle"),
  image: photoField("Image"),
  primaryAction: actionField("Main button"),
  secondaryAction: actionField("Second button"),
  background: optionalSelect(
    "Background (not with a background photo)",
    "Layout default",
    HERO_BACKGROUNDS,
  ),
  mark: photoField("Mark (large, faint, on a primary background)"),
};
