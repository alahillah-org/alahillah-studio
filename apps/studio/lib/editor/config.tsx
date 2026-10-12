"use client";

// The Puck config for one site (P1-09), built from the section registry: every section stays
// registered so existing pages keep rendering, but the palette offers only those whose modules are
// on and that are not hidden or superseded (plan §15.2). Header and footer can't be dragged,
// duplicated, deleted or added again; their fields stay editable (Puck permissions).
import type { Locale } from "@alahillah/i18n";
import { FIELD_ROLE, type SectionModule } from "@alahillah/sections";
import type { ComponentConfig, Config, Field, Fields } from "@puckeditor/core";
import { createElement, type ComponentType, type ReactNode } from "react";
import { PhotoField, type PhotoValue } from "../../components/editor/photo-field";
import { project, type BilingualSchema } from "../bilingual";
import { useCanvas } from "./canvas";
import { PINNED } from "./sections";

const CATEGORY_TITLES = {
  header: "Header",
  content: "Content",
  services: "Services",
  contact: "Contact",
  footer: "Footer",
} as const;

const LOCKED = { drag: false, duplicate: false, delete: false, insert: false };

type PuckRenderProps = Record<string, unknown> & { id: string };

/** Puck's render props → the section's own props: slots become rendered children. */
function SectionCanvas({ section, props }: { section: SectionModule; props: PuckRenderProps }) {
  const { ctx } = useCanvas();
  const { puck: _puck, editMode: _editMode, ...own } = props;
  for (const slot of section.slots) {
    const Slot = own[slot];
    own[slot] =
      typeof Slot === "function" ? createElement(Slot as ComponentType) : (null as ReactNode);
  }
  return <>{section.render(own, ctx)}</>;
}

/**
 * The section's Puck fields with the studio's own editors (P1-17): every photo field, at any depth
 * (Gallery items too), becomes the photo picker. The bilingual spec still comes from the section's
 * own fields, so the picker receives and returns the photo with its alt text in one language.
 */
export function withStudioFields(fields: Fields): Fields {
  const convert = (field: Field): Field => {
    if (field.type === "object" && field.metadata?.[FIELD_ROLE] === "photo") {
      const label = field.label ?? "";
      return {
        type: "custom",
        label,
        metadata: field.metadata,
        render: ({ name, value, onChange, readOnly }) => (
          <PhotoField
            label={label}
            name={name}
            value={value}
            readOnly={readOnly}
            onChange={(next: PhotoValue) => onChange(next)}
          />
        ),
      };
    }
    if (field.type === "object") {
      return { ...field, objectFields: withStudioFields(field.objectFields as Fields) };
    }
    if (field.type === "array") {
      return { ...field, arrayFields: withStudioFields(field.arrayFields as Fields) };
    }
    return field;
  };
  return Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, convert(field)]));
}

/** A section's default props in one language (Puck inserts them as they are). */
export function projectedDefaults(
  section: SectionModule,
  locale: Locale,
  schema: BilingualSchema,
): Record<string, unknown> {
  const doc = {
    root: {},
    content: [{ type: section.type, props: { ...section.defaultProps, id: "default" } }],
  };
  const { id: _id, ...props } = project(doc, locale, schema).content[0]?.props ?? { id: "" };
  return { ...props, _v: section.version };
}

export function buildConfig(
  sections: readonly SectionModule[],
  palette: ReadonlySet<string>,
  locale: Locale,
  schema: BilingualSchema,
): Config {
  const components: Record<string, ComponentConfig> = {};
  for (const section of sections) {
    const pinned = section.type === PINNED.first || section.type === PINNED.last;
    components[section.type] = {
      label: section.label,
      fields: withStudioFields(section.fields),
      defaultProps: projectedDefaults(section, locale, schema),
      ...(pinned ? { permissions: LOCKED } : {}),
      render: (props: PuckRenderProps) => <SectionCanvas section={section} props={props} />,
    } as ComponentConfig;
  }
  const offered = (category: keyof typeof CATEGORY_TITLES) =>
    sections
      .filter((section) => section.category === category && palette.has(section.type))
      .map((section) => section.type);
  return {
    components,
    categories: {
      ...Object.fromEntries(
        (Object.keys(CATEGORY_TITLES) as (keyof typeof CATEGORY_TITLES)[]).map((category) => [
          category,
          { title: CATEGORY_TITLES[category], components: offered(category) },
        ]),
      ),
      // Registered for pages that already use them, never offered.
      hidden: {
        components: sections
          .filter((section) => !palette.has(section.type))
          .map((section) => section.type),
        visible: false,
      },
      other: { visible: false },
    },
  };
}
