import { defineSection } from "../core/define.ts";
import { Footer } from "./component.tsx";
import { footerFields } from "./puck.ts";
import { footerSchema } from "./schema.ts";
import { footerUpgrades } from "./upgrades.ts";

export const footer = defineSection({
  type: "Footer",
  version: 1,
  label: "Footer",
  category: "footer",
  schema: footerSchema,
  fields: footerFields,
  upgrades: footerUpgrades,
  defaultProps: {
    _v: 1,
    variant: "columns",
    tagline: {
      en: "Spotless homes and offices across Dubai.",
      ar: "منازل ومكاتب نظيفة في جميع أنحاء دبي.",
    },
  },
  Component: Footer,
});
