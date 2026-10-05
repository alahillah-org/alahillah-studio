"use client";

/**
 * Approach A: Puck edits the stored `{ en, ar }` document directly. Plain text
 * uses a custom field with an English and an Arabic input; rich text uses an
 * object field with one Puck rich-text editor per language (Puck renders rich
 * text inside object fields, so both stay in the same `{ en, ar }` shape).
 */
import type { Config, CustomField, RichText } from "@puckeditor/core";
import type { Localized } from "@alahillah/i18n";
import { useContentLocale } from "./locale-context";
import { t } from "./messages";
import { Faq, FeatureList, Hero } from "./sections";

function BilingualInput({
  id,
  value,
  onChange,
  readOnly,
  multiline,
}: {
  id: string;
  value: Localized | undefined;
  onChange: (value: Localized) => void;
  readOnly: boolean;
  multiline: boolean;
}) {
  const current: Localized = { en: value?.en ?? "", ar: value?.ar ?? "" };
  const inputClass = "w-full rounded border border-neutral-300 px-2 py-1 text-start";
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-neutral-500" htmlFor={`${id}-en`}>
        {t("englishInput")}
      </label>
      {multiline ? (
        <textarea
          id={`${id}-en`}
          lang="en"
          dir="ltr"
          rows={3}
          className={inputClass}
          value={current.en}
          readOnly={readOnly}
          onChange={(event) => onChange({ ...current, en: event.target.value })}
        />
      ) : (
        <input
          id={`${id}-en`}
          lang="en"
          dir="ltr"
          className={inputClass}
          value={current.en}
          readOnly={readOnly}
          onChange={(event) => onChange({ ...current, en: event.target.value })}
        />
      )}
      <label className="mt-2 text-xs text-neutral-500" htmlFor={`${id}-ar`}>
        {t("arabicInput")}
      </label>
      {multiline ? (
        <textarea
          id={`${id}-ar`}
          aria-describedby={`${id}-en-ref`}
          lang="ar"
          dir="rtl"
          rows={3}
          className={inputClass}
          value={current.ar}
          readOnly={readOnly}
          onChange={(event) => onChange({ ...current, ar: event.target.value })}
        />
      ) : (
        <input
          id={`${id}-ar`}
          aria-describedby={`${id}-en-ref`}
          lang="ar"
          dir="rtl"
          className={inputClass}
          value={current.ar}
          readOnly={readOnly}
          onChange={(event) => onChange({ ...current, ar: event.target.value })}
        />
      )}
      <p id={`${id}-en-ref`} className="text-xs text-neutral-500">
        {t("englishReference")} <bdi>{current.en}</bdi>
      </p>
    </div>
  );
}

function bilingualField(label: string, multiline = false): CustomField<Localized> {
  return {
    type: "custom",
    label,
    render: ({ id, value, onChange, readOnly }) => (
      <BilingualInput
        id={id}
        value={value}
        onChange={onChange}
        readOnly={readOnly ?? false}
        multiline={multiline}
      />
    ),
  };
}

const empty = (): Localized => ({ en: "", ar: "" });
const newId = () => crypto.randomUUID();

interface HeroAProps {
  variant: "centered" | "split";
  title: Localized;
  subtitle: Localized;
  phone: string;
}

interface FeatureListAProps {
  heading: Localized;
  items: { id: string; title: Localized; text: Localized; price: number }[];
}

interface FaqAProps {
  heading: Localized;
  items: { id: string; question: Localized; answer: Localized<RichText> }[];
}

function HeroA({ variant, title, subtitle, phone }: HeroAProps) {
  const locale = useContentLocale();
  return (
    <Hero
      locale={locale}
      variant={variant}
      title={title[locale]}
      subtitle={subtitle[locale]}
      phone={phone}
    />
  );
}

function FeatureListA({ heading, items }: FeatureListAProps) {
  const locale = useContentLocale();
  return (
    <FeatureList
      locale={locale}
      heading={heading[locale]}
      items={items.map((item) => ({
        id: item.id,
        title: item.title[locale],
        text: item.text[locale],
        price: item.price,
      }))}
    />
  );
}

function FaqA({ heading, items }: FaqAProps) {
  const locale = useContentLocale();
  return (
    <Faq
      heading={heading[locale]}
      items={items.map((item) => ({
        id: item.id,
        question: item.question[locale],
        answer: item.answer[locale],
      }))}
    />
  );
}

export const configA: Config<
  { Hero: HeroAProps; FeatureList: FeatureListAProps; Faq: FaqAProps },
  { title: Localized }
> = {
  root: { fields: { title: bilingualField(t("pageTitleField")) } },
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
        title: bilingualField(t("title")),
        subtitle: bilingualField(t("subtitle"), true),
        phone: { type: "text", label: t("phone") },
      },
      defaultProps: {
        variant: "centered",
        title: empty(),
        subtitle: empty(),
        phone: "+971 4 000 0000",
      },
      render: HeroA,
    },
    FeatureList: {
      label: t("featureList"),
      fields: {
        heading: bilingualField(t("heading")),
        items: {
          type: "array",
          label: t("items"),
          arrayFields: {
            id: { type: "text", visible: false },
            title: bilingualField(t("title")),
            text: bilingualField(t("text"), true),
            price: { type: "number", label: t("price"), min: 0 },
          },
          defaultItemProps: () => ({ id: newId(), title: empty(), text: empty(), price: 0 }),
          getItemSummary: (item) => item.title.en || item.title.ar,
        },
      },
      defaultProps: { heading: empty(), items: [] },
      render: FeatureListA,
    },
    Faq: {
      label: t("faq"),
      fields: {
        heading: bilingualField(t("heading")),
        items: {
          type: "array",
          label: t("items"),
          arrayFields: {
            id: { type: "text", visible: false },
            question: bilingualField(t("question")),
            answer: {
              type: "object",
              label: t("answer"),
              objectFields: {
                en: { type: "richtext", label: t("englishInput"), contentEditable: true },
                ar: { type: "richtext", label: t("arabicInput"), contentEditable: true },
              },
            },
          },
          defaultItemProps: () => ({ id: newId(), question: empty(), answer: empty() }),
          getItemSummary: (item) => item.question.en || item.question.ar,
        },
      },
      defaultProps: { heading: empty(), items: [] },
      render: FaqA,
    },
  },
};
