import { defineSection } from "../core/define.ts";
import { ContactForm, QuoteForm } from "./component.tsx";
import { contactFormFields } from "./puck.ts";
import { contactFormSchema } from "./schema.ts";
import { contactFormUpgrades } from "./upgrades.ts";

/** Business Display's enquiry form (module "display", form "contact"). */
export const contactForm = defineSection({
  type: "ContactForm",
  version: 1,
  label: "Contact form",
  category: "contact",
  schema: contactFormSchema,
  fields: contactFormFields,
  upgrades: contactFormUpgrades,
  defaultProps: {
    _v: 1,
    variant: "standard",
    heading: { en: "Send us a message", ar: "أرسل لنا رسالة" },
    intro: { en: "We reply within one working day.", ar: "نرد خلال يوم عمل واحد." },
  },
  Component: ContactForm,
});

/** The same form asking which service (module "quotes", form "quote"). */
export const quoteForm = defineSection({
  type: "QuoteForm",
  version: 1,
  label: "Quote request form",
  category: "contact",
  schema: contactFormSchema,
  fields: contactFormFields,
  upgrades: contactFormUpgrades,
  requiresModules: ["quotes"],
  defaultProps: {
    _v: 1,
    variant: "standard",
    heading: { en: "Request a quote", ar: "اطلب عرض سعر" },
    intro: {
      en: "Tell us what you need and we will send a price.",
      ar: "أخبرنا بما تحتاجه وسنرسل لك السعر.",
    },
  },
  Component: QuoteForm,
});
