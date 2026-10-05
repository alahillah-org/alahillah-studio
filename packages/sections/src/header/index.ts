import { defineSection } from "../core/define.ts";
import { Header } from "./component.tsx";
import { headerFields } from "./puck.ts";
import { headerSchema } from "./schema.ts";
import { headerUpgrades } from "./upgrades.ts";

export const header = defineSection({
  type: "Header",
  version: 1,
  label: "Header",
  category: "header",
  schema: headerSchema,
  fields: headerFields,
  upgrades: headerUpgrades,
  defaultProps: {
    _v: 1,
    variant: "inline",
    action: { label: { en: "Call us", ar: "اتصل بنا" }, kind: "call" },
  },
  Component: Header,
});
