// Puck field builders shared by sections (type-only Puck import: section code never loads Puck).
// Text-family fields are translated (ADR-0010 projection) unless `metadata.localized` is false.
import type { Field } from "@puckeditor/core";
import { ACTION_KINDS } from "./action.tsx";
import { ICON_NAMES } from "./icon-names.ts";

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

/**
 * Marks the fields a host replaces with its own editor: `photo` (a whole photo object: the studio's
 * photo picker) and `linkUrl` (an external link's address, checked as it is typed). Puck reads
 * neither; the bilingual spec still comes from these fields as they are written here.
 */
export const FIELD_ROLE = "role";
export type FieldRole = "photo" | "linkUrl";

/**
 * A photo: a company photo or a template placeholder, its alt text and focal point. The studio
 * edits it with its photo picker (P1-17); `photoId` is never typed by hand there.
 */
export function photoField(label: string): Field {
  return {
    type: "object",
    label,
    metadata: { [FIELD_ROLE]: "photo" satisfies FieldRole },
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
      url: {
        ...sharedTextField("Website address (for links), https://…"),
        metadata: { localized: false, [FIELD_ROLE]: "linkUrl" satisfies FieldRole },
      },
    },
  };
}

/** A choice whose empty option keeps the section's own default (nothing stored). */
export function optionalSelect(
  label: string,
  defaultLabel: string,
  values: readonly string[],
): Field {
  return {
    type: "select",
    label,
    options: [
      { label: defaultLabel, value: undefined },
      ...values.map((value) => ({ label: value, value })),
    ],
  };
}

/** The optional looks of a card section (P1-19; core/schema.ts `appearance`). */
export function appearanceFields(): Record<"grid" | "cardStyle" | "background", Field> {
  return {
    grid: optionalSelect("Card columns", "Fixed (default)", ["auto"]),
    cardStyle: optionalSelect("Card style", "Section default", ["outlined", "elevated"]),
    background: optionalSelect("Background", "Section default", ["plain", "tint", "gradient"]),
  };
}

/** One of the curated icons (core/icons.tsx). */
export function iconField(label: string): Field {
  return optionalSelect(label, "No icon", ICON_NAMES);
}

/** Yes / no, stored only when chosen. */
export function yesNoField(label: string): Field {
  return {
    type: "radio",
    label,
    options: [
      { label: "Yes", value: true },
      { label: "No", value: false },
    ],
  };
}
