// The section registry (plan §13.2): every section, the engine's SectionRegistry built from them,
// palette filtering by module and the per-section bilingual field spec for the editor (ADR-0010).
import { localizeSection, type LocalizedSection } from "@alahillah/engine";
import type { Locale } from "@alahillah/i18n";
import { MODULE_KEYS, MODULES, type ModuleKey } from "@alahillah/modules";
import type { Field, Fields } from "@puckeditor/core";
import type { ReactNode } from "react";
import type { SectionContext } from "./core/context.ts";
import type { SectionModule } from "./core/define.ts";
import { FIELD_ROLE } from "./core/fields.ts";
import { sectionRegistry } from "./definitions.ts";
import { about } from "./about/index.ts";
import { contactForm, quoteForm } from "./contact-form/index.ts";
import { ctaBand } from "./cta-band/index.ts";
import { faq } from "./faq/index.ts";
import { footer } from "./footer/index.ts";
import { gallery } from "./gallery/index.ts";
import { header } from "./header/index.ts";
import { hero } from "./hero/index.ts";
import { hoursContactMap } from "./hours-contact-map/index.ts";
import { serviceDetail } from "./service-detail/index.ts";
import { servicesGrid } from "./services-grid/index.ts";
import { testimonials } from "./testimonials/index.ts";
import { trustStrip } from "./trust-strip/index.ts";

/** Every section, in palette order. Never remove one a site may use: hide it instead. */
export const SECTIONS: readonly SectionModule[] = [
  header,
  hero,
  about,
  servicesGrid,
  serviceDetail,
  gallery,
  testimonials,
  trustStrip,
  faq,
  hoursContactMap,
  contactForm,
  quoteForm,
  ctaBand,
  footer,
];

const BY_TYPE = new Map(SECTIONS.map((section) => [section.type, section]));
if (BY_TYPE.size !== SECTIONS.length) throw new Error("Two sections share a type");

export function getSection(type: string): SectionModule | undefined {
  return BY_TYPE.get(type);
}

/** The engine's view of the sections (versions, upgrades, props validation): definitions.ts. */
export { sectionRegistry } from "./definitions.ts";

/** Modules switched on for a site, always-on ones included. */
export function enabledModules(modules: Record<string, { enabled: boolean }>): Set<ModuleKey> {
  return new Set(
    MODULE_KEYS.filter((key) => MODULES[key].alwaysOn === true || modules[key]?.enabled === true),
  );
}

/**
 * The studio palette for a site: sections that are not hidden and whose modules are all on. Hidden
 * ones stay registered so existing pages keep rendering (plan §15.2).
 */
export function paletteFor(modules: Record<string, { enabled: boolean }>): SectionModule[] {
  const on = enabledModules(modules);
  return SECTIONS.filter(
    (section) => !section.hidden && section.requiresModules.every((key) => on.has(key)),
  );
}

/** One stored section in one language, or null when it is hidden there (ADR-0007). */
export function localize(section: unknown, locale: Locale): LocalizedSection | null {
  return localizeSection(section, locale, sectionRegistry);
}

/** Renders a localized section. Unknown types render nothing (the loader already refused them). */
export function renderSection(section: LocalizedSection, ctx: SectionContext): ReactNode {
  return getSection(section.type)?.render(section.props, ctx) ?? null;
}

// ------------------------------------------------------------- bilingual spec (ADR-0010)

/** Which props hold translated text (ADR-0010 condition 2: derived from the Puck fields). */
export type BilingualField =
  | { kind: "text" }
  | { kind: "array"; item: BilingualSpec }
  | {
      kind: "object";
      fields: BilingualSpec;
      /**
       * A prop that says what the object is about (a photo's `photoId`): when it changes, the other
       * language's text (alt) no longer fits and starts empty, so Checks asks for it (P1-17).
       */
      identity?: string;
    }
  | { kind: "slot" };
export type BilingualSpec = Readonly<Record<string, BilingualField>>;

function fieldSpec(field: Field): BilingualField | null {
  switch (field.type) {
    case "text":
    case "textarea":
    case "richtext":
      return field.metadata?.["localized"] === false ? null : { kind: "text" };
    case "array":
      return { kind: "array", item: bilingualSpec(field.arrayFields as Fields) };
    case "object":
      return field.metadata?.[FIELD_ROLE] === "photo"
        ? {
            kind: "object",
            fields: bilingualSpec(field.objectFields as Fields),
            identity: "photoId",
          }
        : { kind: "object", fields: bilingualSpec(field.objectFields as Fields) };
    case "slot":
      return { kind: "slot" };
    // select, radio, number: shared values. The studio's photo picker (P1-17) replaces photo
    // fields only in its own Puck config, so their alt text is still found through `object`.
    default:
      return null;
  }
}

/** The bilingual spec of a set of Puck fields: only props that hold text, arrays, objects or slots. */
export function bilingualSpec(fields: Fields): BilingualSpec {
  const spec: Record<string, BilingualField> = {};
  for (const [name, field] of Object.entries(fields)) {
    const derived = fieldSpec(field);
    if (derived && (derived.kind !== "object" || Object.keys(derived.fields).length > 0)) {
      spec[name] = derived;
    }
  }
  return spec;
}
