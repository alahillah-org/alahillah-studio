// The engine's view of every section, without React: type, current version, props schema,
// upgrades and slots (plan §13.2). Plain Node scripts load it (`@alahillah/sections/definitions`):
// the snapshot builder (P1-10) and the design validator, which can't import JSX. registry.ts pairs
// each definition with its component; registry.test.tsx keeps the two lists in step.
import { createSectionRegistry, type SectionRegistry } from "@alahillah/engine";
import { aboutSchema } from "./about/schema.ts";
import { aboutUpgrades } from "./about/upgrades.ts";
import { contactFormSchema } from "./contact-form/schema.ts";
import { contactFormUpgrades } from "./contact-form/upgrades.ts";
import { optionalProps } from "./core/schema.ts";
import { ctaBandSchema } from "./cta-band/schema.ts";
import { ctaBandUpgrades } from "./cta-band/upgrades.ts";
import { faqSchema } from "./faq/schema.ts";
import { faqUpgrades } from "./faq/upgrades.ts";
import { footerSchema } from "./footer/schema.ts";
import { footerUpgrades } from "./footer/upgrades.ts";
import { gallerySchema } from "./gallery/schema.ts";
import { galleryUpgrades } from "./gallery/upgrades.ts";
import { headerSchema } from "./header/schema.ts";
import { headerUpgrades } from "./header/upgrades.ts";
import { heroSchema } from "./hero/schema.ts";
import { heroUpgrades } from "./hero/upgrades.ts";
import { hoursContactMapSchema } from "./hours-contact-map/schema.ts";
import { hoursContactMapUpgrades } from "./hours-contact-map/upgrades.ts";
import { serviceDetailSchema } from "./service-detail/schema.ts";
import { serviceDetailUpgrades } from "./service-detail/upgrades.ts";
import { servicesGridSchema } from "./services-grid/schema.ts";
import { servicesGridUpgrades } from "./services-grid/upgrades.ts";
import { testimonialsSchema } from "./testimonials/schema.ts";
import { testimonialsUpgrades } from "./testimonials/upgrades.ts";
import { trustStripSchema } from "./trust-strip/schema.ts";
import { trustStripUpgrades } from "./trust-strip/upgrades.ts";

/** Every section's data, in palette order (the same order as SECTIONS in registry.ts). */
export const SECTION_DEFINITIONS = [
  { type: "Header", version: 1, schema: headerSchema, upgrades: headerUpgrades },
  { type: "Hero", version: 1, schema: heroSchema, upgrades: heroUpgrades },
  { type: "About", version: 1, schema: aboutSchema, upgrades: aboutUpgrades },
  { type: "ServicesGrid", version: 1, schema: servicesGridSchema, upgrades: servicesGridUpgrades },
  {
    type: "ServiceDetail",
    version: 1,
    schema: serviceDetailSchema,
    upgrades: serviceDetailUpgrades,
  },
  { type: "Gallery", version: 1, schema: gallerySchema, upgrades: galleryUpgrades },
  { type: "Testimonials", version: 1, schema: testimonialsSchema, upgrades: testimonialsUpgrades },
  { type: "TrustStrip", version: 1, schema: trustStripSchema, upgrades: trustStripUpgrades },
  { type: "FAQ", version: 1, schema: faqSchema, upgrades: faqUpgrades },
  {
    type: "HoursContactMap",
    version: 1,
    schema: hoursContactMapSchema,
    upgrades: hoursContactMapUpgrades,
  },
  { type: "ContactForm", version: 1, schema: contactFormSchema, upgrades: contactFormUpgrades },
  { type: "QuoteForm", version: 1, schema: contactFormSchema, upgrades: contactFormUpgrades },
  { type: "CTABand", version: 1, schema: ctaBandSchema, upgrades: ctaBandUpgrades },
  { type: "Footer", version: 1, schema: footerSchema, upgrades: footerUpgrades },
] as const;

/** The engine's SectionRegistry: versions, upgrades, props validation, slots, optional props. */
export const sectionRegistry: SectionRegistry = createSectionRegistry(
  SECTION_DEFINITIONS.map((definition) => ({
    type: definition.type,
    version: definition.version,
    schema: definition.schema,
    upgrades: definition.upgrades,
    slots: [],
    optionalText: optionalProps(definition.schema),
  })),
);
