import { defineSection } from "../core/define.ts";
import { About } from "./component.tsx";
import { aboutFields } from "./puck.ts";
import { aboutSchema } from "./schema.ts";
import { aboutUpgrades } from "./upgrades.ts";

export const about = defineSection({
  type: "About",
  version: 1,
  label: "About / intro",
  category: "content",
  schema: aboutSchema,
  fields: aboutFields,
  upgrades: aboutUpgrades,
  defaultProps: {
    _v: 1,
    variant: "text-image",
    eyebrow: { en: "About us", ar: "من نحن" },
    heading: { en: "A local team you can trust", ar: "فريق محلي يمكنك الوثوق به" },
    body: {
      en: "We have served families and businesses across the UAE for over ten years.\n\nOur trained team arrives on time, brings everything needed and leaves every place spotless.",
      ar: "نخدم العائلات والشركات في جميع أنحاء الإمارات منذ أكثر من عشر سنوات.\n\nيصل فريقنا المدرّب في الموعد ويحضر كل ما يلزم ويترك كل مكان نظيفًا تمامًا.",
    },
    image: { photoId: "placeholder:about", alt: { en: "", ar: "" } },
    highlights: [
      {
        id: "h1",
        title: { en: "Trained staff", ar: "فريق مدرّب" },
        body: { en: "Background-checked and insured.", ar: "موظفون موثوقون ومؤمَّن عليهم." },
      },
      {
        id: "h2",
        title: { en: "Fair prices", ar: "أسعار عادلة" },
        body: { en: "Clear quotes before we start.", ar: "عروض أسعار واضحة قبل البدء." },
      },
      {
        id: "h3",
        title: { en: "Fast replies", ar: "ردود سريعة" },
        body: { en: "We answer within the hour.", ar: "نرد خلال ساعة." },
      },
      {
        id: "h4",
        title: { en: "Satisfaction", ar: "رضا العملاء" },
        body: { en: "Not happy? We come back free.", ar: "لست راضيًا؟ نعود مجانًا." },
      },
    ],
  },
  Component: About,
});
