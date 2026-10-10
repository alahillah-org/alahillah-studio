// The section contract (plan §13.2): one object per section with its schema, defaults, Puck fields,
// version, upgrades, module requirements and a plain React component.
import type { ModuleKey } from "@alahillah/modules";
import type { Fields } from "@puckeditor/core";
import { createElement, type ReactNode } from "react";
import { z } from "zod";
import type { SectionContext } from "./context.ts";

export type Props = Record<string, unknown>;

/**
 * Stored props as a section renders them: `{ en, ar }` text becomes the page language's text. On
 * the editor canvas Puck passes inline-editable text as elements, so text is a ReactNode.
 */
export type Projected<T> = T extends readonly (infer U)[]
  ? Projected<U>[]
  : T extends object
    ? [Exclude<keyof T, "en" | "ar">] extends [never]
      ? [keyof T] extends [never]
        ? T
        : ReactNode
      : { [K in keyof T]: Projected<T[K]> }
    : T;

/** Palette groups in the studio. */
export type SectionCategory = "header" | "content" | "services" | "contact" | "footer";

/** The section that replaces a superseded one, and how one instance's stored props carry over. */
export type SupersededBy = { type: string; convert: (props: Props) => Props };

export type SectionArgs<P> = { props: P; ctx: SectionContext };

type ObjectSchema = z.ZodObject<z.ZodRawShape>;

export type SectionSpec<S extends ObjectSchema> = {
  type: string;
  /** Current `_v`. Every section starts at 1 (plan §13.3). */
  version: 1;
  /** Studio label (the studio is English only, plan §15.4). */
  label: string;
  category: SectionCategory;
  schema: S;
  /** Stored props of a new section; they must render a complete section in both languages. */
  defaultProps: Omit<z.input<S>, "id">;
  /** Puck fields. Text fields that must not be translated set `metadata: { localized: false }`. */
  fields: Fields;
  requiresModules?: readonly ModuleKey[];
  /** Hidden from the palette (kept for sites that already use it). */
  hidden?: boolean;
  /** upgrades[N] turns version N props into version N+1 (none yet: everything is at 1). */
  upgrades?: Readonly<Record<number, (props: Props) => Props>>;
  slots?: readonly string[];
  /**
   * A major visual version replaced this section (plan §13.3): the studio's "Upgrade section" swaps
   * one instance for `type`, with props from `convert`. Such a section is hidden from the palette.
   */
  supersededBy?: SupersededBy;
  Component: (args: SectionArgs<Projected<z.output<S>>>) => ReactNode;
};

/** A registered section, with its types erased so sections can share one list. */
export type SectionModule = {
  type: string;
  version: number;
  label: string;
  category: SectionCategory;
  schema: ObjectSchema;
  defaultProps: Props;
  fields: Fields;
  requiresModules: readonly ModuleKey[];
  hidden: boolean;
  upgrades: Readonly<Record<number, (props: Props) => Props>>;
  slots: readonly string[];
  supersededBy: SupersededBy | null;
  /** Optional props (text, image, button…): missing text in a locale hides only that element. */
  optionalText: readonly string[];
  /** The variants of the section's `variant` field, in order. */
  variants: readonly string[];
  /** Renders localized props (the output of the engine's `localizeSection`). */
  render: (props: Props, ctx: SectionContext) => ReactNode;
};

function variantsOf(schema: ObjectSchema): readonly string[] {
  const field = schema.shape["variant"];
  if (!field || !("options" in field) || !Array.isArray(field.options)) return [];
  return field.options.filter((option): option is string => typeof option === "string");
}

export function defineSection<S extends ObjectSchema>(spec: SectionSpec<S>): SectionModule {
  const { Component } = spec;
  return {
    type: spec.type,
    version: spec.version,
    label: spec.label,
    category: spec.category,
    schema: spec.schema,
    defaultProps: spec.defaultProps,
    fields: spec.fields,
    requiresModules: spec.requiresModules ?? [],
    // A superseded version keeps rendering for the pages that use it, but new ones can't add it.
    hidden: (spec.hidden ?? false) || spec.supersededBy !== undefined,
    upgrades: spec.upgrades ?? {},
    slots: spec.slots ?? [],
    supersededBy: spec.supersededBy ?? null,
    // Any optional prop (optional text, an optional image or action) hides only its own element
    // when its text is missing in a locale; required text hides the section.
    optionalText: Object.entries(spec.schema.shape)
      .filter(([, field]) => z.safeParse(field, undefined).success)
      .map(([key]) => key),
    variants: variantsOf(spec.schema),
    // The engine localized and validated these props against `schema` (the load pipeline).
    render: (props, ctx) =>
      createElement(Component, { props: props as Projected<z.output<S>>, ctx }),
  };
}
