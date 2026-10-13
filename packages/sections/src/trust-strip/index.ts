import { defineSection } from "../core/define.ts";
import { TrustStrip } from "./component.tsx";
import { trustStripFields } from "./puck.ts";
import { trustStripSchema } from "./schema.ts";
import { trustStripUpgrades } from "./upgrades.ts";

export const trustStrip = defineSection({
  type: "TrustStrip",
  version: 1,
  label: "Trust strip (facts)",
  category: "content",
  schema: trustStripSchema,
  fields: trustStripFields,
  upgrades: trustStripUpgrades,
  // Facts any honest business can state; edit them to the business's own.
  defaultProps: {
    _v: 1,
    variant: "row",
    items: [
      {
        id: "fact-1",
        icon: "badge-check",
        value: { en: "Clear prices", ar: "أسعار واضحة" },
        label: { en: "Agreed before we start", ar: "نتفق عليها قبل أن نبدأ" },
      },
      {
        id: "fact-2",
        icon: "calendar-check",
        value: { en: "Easy booking", ar: "حجز سهل" },
        label: { en: "By phone or WhatsApp", ar: "بالهاتف أو واتساب" },
      },
      {
        id: "fact-3",
        icon: "shield-check",
        value: { en: "Careful work", ar: "عمل متقن" },
        label: { en: "Done properly, every time", ar: "بإتقان في كل مرة" },
      },
    ],
  },
  Component: TrustStrip,
});
