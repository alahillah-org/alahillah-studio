import { defineSection } from "../core/define.ts";
import { CtaBand } from "./component.tsx";
import { ctaBandFields } from "./puck.ts";
import { ctaBandSchema } from "./schema.ts";
import { ctaBandUpgrades } from "./upgrades.ts";

export const ctaBand = defineSection({
  type: "CTABand",
  version: 1,
  label: "Call-to-action band",
  category: "contact",
  schema: ctaBandSchema,
  fields: ctaBandFields,
  upgrades: ctaBandUpgrades,
  defaultProps: {
    _v: 1,
    variant: "primary",
    heading: { en: "Ready to book?", ar: "هل أنت جاهز للحجز؟" },
    body: {
      en: "Call or message us and get a quote in minutes.",
      ar: "اتصل بنا أو راسلنا واحصل على عرض سعر خلال دقائق.",
    },
    primaryAction: { label: { en: "Call us", ar: "اتصل بنا" }, kind: "call" },
    secondaryAction: { label: { en: "WhatsApp", ar: "واتساب" }, kind: "whatsapp" },
  },
  Component: CtaBand,
});
