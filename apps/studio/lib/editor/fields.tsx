"use client";

// Sidebar fields in the edited language (ADR-0010 conditions 4 and 5): text, textarea and rich
// text fields get that language's direction, and in Arabic a read-only "EN: …" line with the
// English text underneath (plan §15.4; no Translate button in Phase 1, ADR-0015). Puck renders the
// default field as `children`; we only wrap it.
import { directionOf, type Locale } from "@alahillah/i18n";
import { createUsePuck, type Overrides } from "@puckeditor/core";
import { useTranslations } from "next-intl";
import { createContext, useContext, type ReactNode } from "react";

export type FieldReference = {
  locale: Locale;
  /** The other language's text of a selected component's field (`name` as Puck gives it). */
  referenceFor: (componentId: string, name: string) => string | undefined;
};

const ReferenceContext = createContext<FieldReference | null>(null);
export const FieldReferenceProvider = ReferenceContext.Provider;

const usePuckSelector = createUsePuck();

/** `items[0].question`, `items.0.question` and `image.alt` all become path segments. */
export function fieldPath(name: string): string[] {
  return name.split(/[.[\]]+/).filter((part) => part !== "");
}

/** The value at a field path inside a component's stored props. */
export function valueAt(props: unknown, path: readonly string[]): unknown {
  let value: unknown = props;
  for (const part of path) {
    if (Array.isArray(value)) value = value[Number(part)];
    else if (value !== null && typeof value === "object")
      value = (value as Record<string, unknown>)[part];
    else return undefined;
  }
  return value;
}

function LocalizedField({
  children,
  name,
  localized,
}: {
  children: ReactNode;
  name: string;
  localized: boolean;
}) {
  const t = useTranslations("studio.editor");
  const reference = useContext(ReferenceContext);
  const selectedId = usePuckSelector((puck) => {
    const id = puck.selectedItem?.props["id"];
    return typeof id === "string" ? id : null;
  });
  if (!reference || !localized) return <>{children}</>;
  const { locale, referenceFor } = reference;
  const english = locale === "ar" && selectedId ? referenceFor(selectedId, name) : undefined;
  return (
    <div dir={directionOf(locale)} lang={locale}>
      {children}
      {locale === "ar" ? (
        <p
          data-testid="en-reference"
          dir="ltr"
          lang="en"
          className="mt-1 text-xs [overflow-wrap:anywhere] text-neutral-600"
        >
          {english ? t("enReference", { text: english }) : t("enReferenceEmpty")}
        </p>
      ) : null}
    </div>
  );
}

type FieldProps = {
  children: ReactNode;
  name: string;
  field: { metadata?: Record<string, unknown> | undefined };
};

const wrap = ({ children, name, field }: FieldProps) => (
  <LocalizedField name={name} localized={field.metadata?.["localized"] !== false}>
    {children}
  </LocalizedField>
);

export const FIELD_TYPES: Overrides["fieldTypes"] = {
  text: wrap,
  textarea: wrap,
  richtext: wrap,
};
