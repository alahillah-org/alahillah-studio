import { defineSection } from "../core/define.ts";
import { ServicesGrid } from "./component.tsx";
import { servicesGridFields } from "./puck.ts";
import { servicesGridSchema } from "./schema.ts";
import { servicesGridUpgrades } from "./upgrades.ts";

export const servicesGrid = defineSection({
  type: "ServicesGrid",
  version: 1,
  label: "Services grid",
  category: "services",
  schema: servicesGridSchema,
  fields: servicesGridFields,
  upgrades: servicesGridUpgrades,
  requiresModules: ["services"],
  defaultProps: {
    _v: 1,
    variant: "cards",
    heading: { en: "Our services", ar: "خدماتنا" },
    intro: {
      en: "Choose a service or ask us for a custom quote.",
      ar: "اختر خدمة أو اطلب عرض سعر مخصصًا.",
    },
    source: "featured",
    showPrices: true,
    action: { label: { en: "All services", ar: "جميع الخدمات" }, kind: "page", pageId: "services" },
  },
  Component: ServicesGrid,
});
