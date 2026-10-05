import { defineSection } from "../core/define.ts";
import { ServiceDetail } from "./component.tsx";
import { serviceDetailFields } from "./puck.ts";
import { serviceDetailSchema } from "./schema.ts";
import { serviceDetailUpgrades } from "./upgrades.ts";

export const serviceDetail = defineSection({
  type: "ServiceDetail",
  version: 1,
  label: "Service detail page",
  category: "services",
  schema: serviceDetailSchema,
  fields: serviceDetailFields,
  upgrades: serviceDetailUpgrades,
  requiresModules: ["services"],
  defaultProps: {
    _v: 1,
    variant: "standard",
    showPrice: true,
    action: { label: { en: "Ask on WhatsApp", ar: "اسأل عبر واتساب" }, kind: "whatsapp" },
  },
  Component: ServiceDetail,
});
