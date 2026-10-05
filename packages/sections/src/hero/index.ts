import { defineSection } from "../core/define.ts";
import { Hero } from "./component.tsx";
import { heroFields } from "./puck.ts";
import { heroSchema } from "./schema.ts";
import { heroUpgrades } from "./upgrades.ts";

export const hero = defineSection({
  type: "Hero",
  version: 1,
  label: "Hero",
  category: "content",
  schema: heroSchema,
  fields: heroFields,
  upgrades: heroUpgrades,
  defaultProps: {
    _v: 1,
    variant: "split",
    eyebrow: { en: "Welcome", ar: "أهلًا بكم" },
    title: { en: "Quality service, close to you", ar: "خدمة متميزة بالقرب منك" },
    subtitle: {
      en: "Friendly experts, fair prices and quick answers. Call or message us today.",
      ar: "خبراء ودودون وأسعار عادلة وردود سريعة. اتصل بنا أو راسلنا اليوم.",
    },
    image: { photoId: "placeholder:hero", alt: { en: "", ar: "" } },
    primaryAction: { label: { en: "Call us", ar: "اتصل بنا" }, kind: "call" },
    secondaryAction: { label: { en: "WhatsApp", ar: "واتساب" }, kind: "whatsapp" },
  },
  Component: Hero,
});
