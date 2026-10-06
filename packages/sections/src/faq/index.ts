import { defineSection } from "../core/define.ts";
import { Faq } from "./component.tsx";
import { faqFields } from "./puck.ts";
import { faqSchema } from "./schema.ts";
import { faqUpgrades } from "./upgrades.ts";

export const faq = defineSection({
  type: "FAQ",
  version: 1,
  label: "FAQ",
  category: "content",
  schema: faqSchema,
  fields: faqFields,
  upgrades: faqUpgrades,
  defaultProps: {
    _v: 1,
    variant: "accordion",
    heading: { en: "Questions and answers", ar: "أسئلة وأجوبة" },
    exclusive: true,
    items: [
      {
        id: "q1",
        question: { en: "Do you bring your own equipment?", ar: "هل تحضرون معداتكم الخاصة؟" },
        answer: {
          en: "Yes. We bring all equipment and cleaning products.",
          ar: "نعم، نحضر جميع المعدات ومواد التنظيف.",
        },
      },
      {
        id: "q2",
        question: { en: "How do I book?", ar: "كيف أحجز؟" },
        answer: {
          en: "Call us or send us a WhatsApp message.",
          ar: "اتصل بنا أو أرسل لنا رسالة واتساب.",
        },
      },
      {
        id: "q3",
        question: { en: "Which areas do you cover?", ar: "ما المناطق التي تغطونها؟" },
        answer: { en: "All of Dubai and Sharjah.", ar: "جميع مناطق دبي والشارقة." },
      },
    ],
  },
  Component: Faq,
});
