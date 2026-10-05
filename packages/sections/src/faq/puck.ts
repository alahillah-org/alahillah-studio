import type { Fields } from "@puckeditor/core";
import { newItemId, textareaField, textField, variantField } from "../core/fields.ts";
import { FAQ_VARIANTS } from "./schema.ts";

export const faqFields: Fields = {
  variant: variantField("Layout", FAQ_VARIANTS),
  heading: textField("Heading"),
  intro: textareaField("Intro"),
  exclusive: {
    type: "radio",
    label: "One answer open at a time",
    options: [
      { label: "Yes", value: true },
      { label: "No", value: false },
    ],
  },
  items: {
    type: "array",
    label: "Questions",
    min: 1,
    max: 20,
    defaultItemProps: () => ({ id: newItemId() }),
    arrayFields: { question: textField("Question"), answer: textareaField("Answer") },
    getItemSummary: (item, index) =>
      typeof item["question"] === "string" && item["question"]
        ? item["question"]
        : `Question ${(index ?? 0) + 1}`,
  },
};
