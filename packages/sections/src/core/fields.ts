// Puck field builders shared by sections (type-only Puck import: section code never loads Puck).
// Text-family fields are translated (ADR-0010 projection) unless `metadata.localized` is false.
import type { Field } from "@puckeditor/core";
import { ACTION_KINDS } from "./action.tsx";

/** A new array item's id: translations follow the item when it moves (ADR-0010). */
export function newItemId(): string {
  return crypto.randomUUID();
}

/** One-line text, edited inline on the canvas. */
export function textField(label: string): Field {
  return { type: "text", label, contentEditable: true };
}

/** Several lines (paragraphs split on blank lines), edited inline on the canvas. */
export function textareaField(label: string): Field {
  return { type: "textarea", label, contentEditable: true };
}

/** Text that is the same in both languages: ids, links, numbers typed as text. */
export function sharedTextField(label: string): Field {
  return { type: "text", label, metadata: { localized: false } };
}

export function variantField(label: string, options: readonly string[]): Field {
  return { type: "select", label, options: options.map((value) => ({ label: value, value })) };
}

/** A photo: picker in P1-08/P1-09; until then the photo id is typed (placeholder:<name>). */
export function photoField(label: string): Field {
  return {
    type: "object",
    label,
    objectFields: {
      photoId: sharedTextField("Photo"),
      alt: { type: "text", label: "Alt text" },
      focal: {
        type: "object",
        label: "Focal point",
        objectFields: {
          x: { type: "number", label: "x (0–1)", min: 0, max: 1, step: 0.05 },
          y: { type: "number", label: "y (0–1)", min: 0, max: 1, step: 0.05 },
        },
      },
    },
  };
}

export function actionField(label: string): Field {
  return {
    type: "object",
    label,
    objectFields: {
      label: { type: "text", label: "Label" },
      kind: {
        type: "select",
        label: "Does",
        options: ACTION_KINDS.map((value) => ({ label: value, value })),
      },
      pageId: sharedTextField("Page id (for page links)"),
    },
  };
}
