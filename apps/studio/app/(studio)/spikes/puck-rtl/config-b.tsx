"use client";

/**
 * Approach B: Puck edits single-locale props projected from the stored
 * `{ en, ar }` document (see lib/bilingual). Normal Puck fields, so inline
 * editing on the canvas works for text and rich text.
 */
import type { Config, RichText } from "@puckeditor/core";
import { useContentLocale } from "./locale-context";
import { t } from "./messages";
import { Faq, FeatureList, Hero } from "./sections";

const newId = () => crypto.randomUUID();

interface HeroBProps {
  variant: "centered" | "split";
  title: string;
  subtitle: string;
  phone: string;
}

interface FeatureListBProps {
  heading: string;
  items: { id: string; title: string; text: string; price: number }[];
}

interface FaqBProps {
  heading: string;
  items: { id: string; question: string; answer: RichText }[];
}

function HeroB(props: HeroBProps) {
  const locale = useContentLocale();
  return <Hero locale={locale} {...props} />;
}

function FeatureListB(props: FeatureListBProps) {
  const locale = useContentLocale();
  return <FeatureList locale={locale} {...props} />;
}

function FaqB(props: FaqBProps) {
  return <Faq {...props} />;
}

export const configB: Config<
  { Hero: HeroBProps; FeatureList: FeatureListBProps; Faq: FaqBProps },
  { title: string }
> = {
  root: { fields: { title: { type: "text", label: t("pageTitleField") } } },
  components: {
    Hero: {
      label: t("hero"),
      fields: {
        variant: {
          type: "select",
          label: t("variant"),
          options: [
            { label: t("centered"), value: "centered" },
            { label: t("split"), value: "split" },
          ],
        },
        title: { type: "text", label: t("title"), contentEditable: true },
        subtitle: { type: "textarea", label: t("subtitle"), contentEditable: true },
        phone: { type: "text", label: t("phone") },
      },
      defaultProps: { variant: "centered", title: "", subtitle: "", phone: "+971 4 000 0000" },
      render: HeroB,
    },
    FeatureList: {
      label: t("featureList"),
      fields: {
        heading: { type: "text", label: t("heading"), contentEditable: true },
        items: {
          type: "array",
          label: t("items"),
          arrayFields: {
            id: { type: "text", visible: false },
            title: { type: "text", label: t("title"), contentEditable: true },
            text: { type: "textarea", label: t("text"), contentEditable: true },
            price: { type: "number", label: t("price"), min: 0 },
          },
          defaultItemProps: () => ({ id: newId(), title: "", text: "", price: 0 }),
          getItemSummary: (item) => item.title,
        },
      },
      defaultProps: { heading: "", items: [] },
      render: FeatureListB,
    },
    Faq: {
      label: t("faq"),
      fields: {
        heading: { type: "text", label: t("heading"), contentEditable: true },
        items: {
          type: "array",
          label: t("items"),
          arrayFields: {
            id: { type: "text", visible: false },
            question: { type: "text", label: t("question"), contentEditable: true },
            answer: { type: "richtext", label: t("answer"), contentEditable: true },
          },
          defaultItemProps: () => ({ id: newId(), question: "", answer: "" }),
          getItemSummary: (item) => item.question,
        },
      },
      defaultProps: { heading: "", items: [] },
      render: FaqB,
    },
  },
};
