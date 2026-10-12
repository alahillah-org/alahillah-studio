/**
 * Approach B of the P0-01 spike: project a bilingual page ({ en, ar } text) to
 * single-locale props for Puck, and merge Puck's edits back into the active
 * locale only. Pure functions: no Puck import, no mutation of inputs.
 *
 * Structure (order, added/removed components, non-text props) always comes
 * from the edited data. Text for the other locale comes from the stored
 * document, matched by component id (anywhere in the tree, so moves between
 * slots keep their text) and by array-item id (so reordering keeps each item's
 * translation).
 */
import type { Locale } from "@alahillah/i18n";

export type FieldSpec =
  | { readonly kind: "text" }
  | { readonly kind: "array"; readonly item: ComponentSpec }
  | {
      readonly kind: "object";
      readonly fields: ComponentSpec;
      /** A prop naming what the object is about (a photo's id): changed, the other language's text starts empty. */
      readonly identity?: string;
    }
  | { readonly kind: "slot" };

/** Which props of a component hold translatable text, arrays or slots. Other props are shared. */
export type ComponentSpec = Readonly<Record<string, FieldSpec>>;

export interface BilingualSchema {
  readonly root?: ComponentSpec;
  readonly components: Readonly<Record<string, ComponentSpec>>;
}

export type Props = Record<string, unknown>;

export interface ComponentData {
  type: string;
  props: Props & { id: string };
}

/** The Puck `Data` shape we use (slots, no legacy zones). */
export interface PageData {
  root: { props?: Props };
  content: ComponentData[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isComponent(value: unknown): value is ComponentData {
  return (
    isRecord(value) &&
    typeof value["type"] === "string" &&
    isRecord(value["props"]) &&
    typeof value["props"]["id"] === "string"
  );
}

function otherLocale(locale: Locale): Locale {
  return locale === "en" ? "ar" : "en";
}

function specFor(schema: BilingualSchema, type: string): ComponentSpec {
  return schema.components[type] ?? {};
}

// ---------------------------------------------------------------- project

export function project(doc: PageData, locale: Locale, schema: BilingualSchema): PageData {
  const projectComponent = (component: ComponentData): ComponentData => ({
    type: component.type,
    props: {
      ...projectProps(component.props, specFor(schema, component.type)),
      id: component.props.id,
    },
  });

  const projectValue = (field: FieldSpec, value: unknown): unknown => {
    switch (field.kind) {
      case "text": {
        const text = isRecord(value) ? value[locale] : undefined;
        return typeof text === "string" ? text : "";
      }
      case "array":
        return Array.isArray(value)
          ? value.map((item) => (isRecord(item) ? projectProps(item, field.item) : item))
          : value;
      case "object":
        return isRecord(value) ? projectProps(value, field.fields) : value;
      case "slot":
        return Array.isArray(value)
          ? value.map((entry: unknown) => (isComponent(entry) ? projectComponent(entry) : entry))
          : value;
    }
  };

  const projectProps = (props: Props, spec: ComponentSpec): Props => {
    const result: Props = { ...props };
    for (const [key, field] of Object.entries(spec)) {
      if (key in props) result[key] = projectValue(field, props[key]);
    }
    return result;
  };

  const root = doc.root.props
    ? { ...doc.root, props: projectProps(doc.root.props, schema.root ?? {}) }
    : { ...doc.root };
  return structuredClone({ root, content: doc.content.map(projectComponent) });
}

// ---------------------------------------------------------------- merge

/**
 * Every stored component by id, in tree (pre-)order. Ids should be unique,
 * but hand-edited JSON can repeat one; the k-th occurrence in the edited tree
 * then matches the k-th stored occurrence, so text never leaks between them.
 */
function indexComponents(doc: PageData, schema: BilingualSchema): Map<string, ComponentData[]> {
  const index = new Map<string, ComponentData[]>();
  const visit = (component: ComponentData) => {
    const list = index.get(component.props.id);
    if (list) list.push(component);
    else index.set(component.props.id, [component]);
    for (const [key, field] of Object.entries(specFor(schema, component.type))) {
      const value = component.props[key];
      if (field.kind === "slot" && Array.isArray(value)) value.filter(isComponent).forEach(visit);
    }
  };
  doc.content.forEach(visit);
  return index;
}

/**
 * Merges `edited` (single-locale data from Puck) into `doc` for `locale`.
 * `createId` names array items that are new or duplicated (a duplicate keeps
 * the source item's text in the other locale).
 */
export function merge(
  doc: PageData,
  edited: PageData,
  locale: Locale,
  schema: BilingualSchema,
  createId: () => string,
  /**
   * Stored props for a component that is not in `doc` yet: the source of a duplicate, or the
   * section's default props for a fresh insert, so the other language keeps that text.
   */
  sourceOf?: (component: ComponentData) => Props | undefined,
): PageData {
  const other = otherLocale(locale);
  const stored = indexComponents(doc, schema);
  const occurrences = new Map<string, number>();

  const mergeText = (storedValue: unknown, editedValue: unknown): unknown => {
    // A stored value that is not { en, ar } (schema drift, legacy data) was
    // projected as "": keep it unless the user actually typed something.
    if (!isRecord(storedValue) && storedValue !== undefined && editedValue === "")
      return storedValue;
    const kept = isRecord(storedValue) ? storedValue[other] : undefined;
    const texts = {
      [locale]: typeof editedValue === "string" ? editedValue : "",
      [other]: typeof kept === "string" ? kept : "",
    };
    return { en: texts["en"], ar: texts["ar"] };
  };

  const mergeArray = (storedValue: unknown, editedValue: unknown, itemSpec: ComponentSpec) => {
    if (!Array.isArray(editedValue)) return editedValue;
    const sources = new Map<string, Props>();
    if (Array.isArray(storedValue)) {
      for (const item of storedValue) {
        if (isRecord(item) && typeof item["id"] === "string") sources.set(item["id"], item);
      }
    }
    const seen = new Set<string>();
    return editedValue.map((item: unknown, index: number) => {
      if (!isRecord(item)) return item;
      const ownId = typeof item["id"] === "string" ? item["id"] : undefined;
      if (ownId === undefined) {
        // Items without ids (hand-written JSON) fall back to matching by
        // position against stored items that also have no id. No id is added,
        // so an unedited round trip stays exact.
        const positional = Array.isArray(storedValue) ? storedValue[index] : undefined;
        const source =
          isRecord(positional) && positional["id"] === undefined ? positional : undefined;
        return mergeProps(source, item, itemSpec);
      }
      const source = sources.get(ownId);
      const id = seen.has(ownId) ? createId() : ownId;
      seen.add(id);
      return { ...mergeProps(source, item, itemSpec), id };
    });
  };

  const mergeComponent = (component: ComponentData): ComponentData => {
    const nth = occurrences.get(component.props.id) ?? 0;
    occurrences.set(component.props.id, nth + 1);
    const match = stored.get(component.props.id)?.[nth];
    const source = match
      ? match.type === component.type
        ? match.props
        : undefined
      : sourceOf?.(component);
    return {
      type: component.type,
      props: {
        ...mergeProps(source, component.props, specFor(schema, component.type)),
        id: component.props.id,
      },
    };
  };

  const mergeProps = (source: Props | undefined, props: Props, spec: ComponentSpec): Props => {
    const result: Props = { ...props };
    for (const [key, field] of Object.entries(spec)) {
      if (!(key in props)) continue;
      const storedValue = source?.[key];
      switch (field.kind) {
        case "text":
          result[key] = mergeText(storedValue, props[key]);
          break;
        case "array":
          result[key] = mergeArray(storedValue, props[key], field.item);
          break;
        case "object": {
          const value = props[key];
          const same =
            field.identity === undefined ||
            (isRecord(storedValue) &&
              isRecord(value) &&
              storedValue[field.identity] === value[field.identity]);
          result[key] = isRecord(value)
            ? mergeProps(
                isRecord(storedValue) && same ? storedValue : undefined,
                value,
                field.fields,
              )
            : value;
          break;
        }
        case "slot": {
          const value = props[key];
          result[key] = Array.isArray(value)
            ? value.map((entry: unknown) => (isComponent(entry) ? mergeComponent(entry) : entry))
            : value;
          break;
        }
      }
    }
    return result;
  };

  const root = edited.root.props
    ? { ...edited.root, props: mergeProps(doc.root.props, edited.root.props, schema.root ?? {}) }
    : { ...edited.root };
  return structuredClone({ root, content: edited.content.map(mergeComponent) });
}
