import { defineSection } from "../core/define.ts";
import { Testimonials } from "./component.tsx";
import { testimonialsFields } from "./puck.ts";
import { testimonialsSchema } from "./schema.ts";
import { testimonialsUpgrades } from "./upgrades.ts";

export const testimonials = defineSection({
  type: "Testimonials",
  version: 1,
  label: "Testimonials",
  category: "content",
  schema: testimonialsSchema,
  fields: testimonialsFields,
  upgrades: testimonialsUpgrades,
  defaultProps: {
    _v: 1,
    variant: "cards",
    heading: { en: "What our customers say", ar: "ماذا يقول عملاؤنا" },
    items: [
      {
        id: "t1",
        quote: {
          en: "On time, friendly and the flat has never looked better.",
          ar: "وصلوا في الموعد وكانوا ودودين، ولم تكن الشقة بهذه النظافة من قبل.",
        },
        author: { en: "Sara A.", ar: "سارة أ." },
        detail: { en: "Dubai Marina", ar: "دبي مارينا" },
        rating: 5,
      },
      {
        id: "t2",
        quote: {
          en: "Clear price on WhatsApp and no surprises.",
          ar: "سعر واضح عبر واتساب ودون مفاجآت.",
        },
        author: { en: "Omar K.", ar: "عمر ك." },
        detail: { en: "Al Barsha", ar: "البرشاء" },
        rating: 5,
      },
      {
        id: "t3",
        quote: {
          en: "They cleaned our office overnight before a big visit.",
          ar: "نظفوا مكتبنا خلال الليل قبل زيارة مهمة.",
        },
        author: { en: "Priya N.", ar: "بريا ن." },
        detail: { en: "Business Bay", ar: "الخليج التجاري" },
        rating: 4,
      },
    ],
  },
  Component: Testimonials,
});
