// @alahillah/sections: versioned website sections (plan §13.2, §15.3). Render code is plain React +
// Tailwind; Puck appears only as types in each section's puck.ts. See README.md.
export { isolateLtr, Text } from "./core/bidi.tsx";
export type {
  FormsConfig,
  LanguageLink,
  LocalizedPhoto,
  NavItem,
  ResolvedImage,
  SectionContext,
  ServiceItem,
  SiteInfo,
  SocialNetwork,
  Weekday,
} from "./core/context.ts";
export { defineSection } from "./core/define.ts";
export { FIELD_ROLE, type FieldRole } from "./core/fields.ts";
export type { Projected, SectionCategory, SectionModule, SupersededBy } from "./core/define.ts";
export { PLACEHOLDER_NAMES, placeholderResolver } from "./core/image.tsx";
export { labelsFor, type SectionLabels } from "./core/labels.ts";
export { formatPhone, telHref, whatsappHref } from "./core/phone.ts";
export { CONSENT_TEXT_VERSION } from "./contact-form/consent.ts";
export { FloatingContact, type FloatingContactMode } from "./floating-contact/component.tsx";
export {
  bilingualSpec,
  enabledModules,
  getSection,
  localize,
  paletteFor,
  renderSection,
  SECTIONS,
  sectionRegistry,
  type BilingualField,
  type BilingualSpec,
} from "./registry.ts";
export { sampleContext, sampleServices, sampleSite } from "./sample.ts";
