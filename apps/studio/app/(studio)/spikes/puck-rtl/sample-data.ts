/**
 * The stored bilingual document both approaches start from, and the schema
 * approach B uses to project and merge it. Same stored shape for A and B, so
 * the JSON panels are directly comparable.
 */
import type { BilingualSchema, PageData } from "../../../../lib/bilingual";

export const schema: BilingualSchema = {
  root: { title: { kind: "text" } },
  components: {
    Hero: { title: { kind: "text" }, subtitle: { kind: "text" } },
    FeatureList: {
      heading: { kind: "text" },
      items: { kind: "array", item: { title: { kind: "text" }, text: { kind: "text" } } },
    },
    Faq: {
      heading: { kind: "text" },
      items: { kind: "array", item: { question: { kind: "text" }, answer: { kind: "text" } } },
    },
  },
};

export function sampleDocument(): PageData {
  return {
    root: { props: { title: { en: "Bright Clean", ar: "برايت كلين" } } },
    content: [
      {
        type: "Hero",
        props: {
          id: "Hero-1",
          variant: "centered",
          title: { en: "Spotless homes in Dubai", ar: "منازل نظيفة تماماً في دبي" },
          subtitle: {
            en: "Trusted cleaners since 2015. Book online in 2 minutes.",
            ar: "عمال نظافة موثوقون منذ 2015. احجز عبر الإنترنت خلال دقيقتين.",
          },
          phone: "+971 4 123 4567",
        },
      },
      {
        type: "FeatureList",
        props: {
          id: "FeatureList-1",
          heading: { en: "Our services", ar: "خدماتنا" },
          items: [
            {
              id: "f1",
              title: { en: "Deep cleaning", ar: "تنظيف عميق" },
              text: { en: "Kitchens, bathrooms and balconies.", ar: "المطابخ والحمامات والشرفات." },
              price: 350,
            },
            {
              id: "f2",
              title: { en: "Sofa cleaning", ar: "تنظيف الكنب" },
              text: {
                en: "Fabric and leather, 3-seat or L-shape.",
                ar: "قماش وجلد، 3 مقاعد أو كنب زاوية.",
              },
              price: 150,
            },
            {
              id: "f3",
              title: { en: "Move-out cleaning", ar: "تنظيف عند الانتقال" },
              text: {
                en: "Get your Ejari deposit back.",
                ar: "استرجع مبلغ التأمين الخاص بعقد الإيجار.",
              },
              price: 890.5,
            },
          ],
        },
      },
      {
        type: "Faq",
        props: {
          id: "Faq-1",
          heading: { en: "Questions", ar: "أسئلة شائعة" },
          items: [
            {
              id: "q1",
              question: {
                en: "How much is a 2-bedroom flat?",
                ar: "كم تبلغ تكلفة تنظيف شقة من غرفتين؟",
              },
              answer: {
                en: "<p>From <strong>AED 250</strong>. Call +971 4 123 4567 or WhatsApp us.</p>",
                ar: "<p>يبدأ السعر من <strong>AED 250</strong>. اتصل على +971 4 123 4567 أو راسلنا على WhatsApp.</p>",
              },
            },
            {
              id: "q2",
              question: { en: "Do you bring supplies?", ar: "هل تحضرون مواد التنظيف؟" },
              answer: {
                en: "<p>Yes, eco-friendly products are included.</p>",
                ar: "<p>نعم، المنتجات الصديقة للبيئة مشمولة.</p>",
              },
            },
          ],
        },
      },
    ],
  };
}
