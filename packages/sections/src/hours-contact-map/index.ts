import { defineSection } from "../core/define.ts";
import { HoursContactMap } from "./component.tsx";
import { hoursContactMapFields } from "./puck.ts";
import { hoursContactMapSchema } from "./schema.ts";
import { hoursContactMapUpgrades } from "./upgrades.ts";

export const hoursContactMap = defineSection({
  type: "HoursContactMap",
  version: 1,
  label: "Hours, contact and map",
  category: "contact",
  schema: hoursContactMapSchema,
  fields: hoursContactMapFields,
  upgrades: hoursContactMapUpgrades,
  defaultProps: {
    _v: 1,
    variant: "split",
    heading: { en: "Visit or contact us", ar: "زرنا أو تواصل معنا" },
    intro: {
      en: "We reply to calls and WhatsApp messages every day.",
      ar: "نرد على المكالمات ورسائل واتساب يوميًا.",
    },
    location: { lat: 25.2048, lng: 55.2708 },
  },
  Component: HoursContactMap,
});
