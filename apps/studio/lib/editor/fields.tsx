"use client";

// Sidebar fields in the edited language (ADR-0010 conditions 4 and 5): text, textarea and rich
// text fields get that language's direction, and in Arabic a read-only "EN: …" line with the
// English text underneath (plan §15.4; no Translate button in Phase 1, ADR-0015). Puck renders the
// default field as `children`; we only wrap it. An external link's address (P1-17) also says, as it
// is typed, when it isn't a safe https:// address.
import { isSafeLinkUrl } from "@alahillah/engine";
import { directionOf, type Locale } from "@alahillah/i18n";
import { FIELD_ROLE } from "@alahillah/sections";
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

/** The language being edited (English outside the editor). */
export function useEditedLocale(): Locale {
  return useContext(ReferenceContext)?.locale ?? "en";
}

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

export function LocalizedField({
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
  id?: string | undefined;
  value: unknown;
  field: { metadata?: Record<string, unknown> | undefined };
};

/** Under a link's address: what is wrong with it, until it is a safe https:// address. */
function LinkUrlProblem({ value, id }: { value: unknown; id?: string | undefined }) {
  const t = useTranslations("studio.editor");
  if (value === undefined || value === "" || isSafeLinkUrl(value)) return null;
  return (
    <p
      role="alert"
      id={id ? `${id}-problem` : undefined}
      data-testid="link-url-problem"
      className="text-destructive mt-1 text-xs"
    >
      {t("linkInvalid")}
    </p>
  );
}

const wrap = ({ children, name, id, value, field }: FieldProps) => (
  <LocalizedField name={name} localized={field.metadata?.["localized"] !== false}>
    {children}
    {field.metadata?.[FIELD_ROLE] === "linkUrl" ? <LinkUrlProblem value={value} id={id} /> : null}
  </LocalizedField>
);

export const FIELD_TYPES: Overrides["fieldTypes"] = {
  text: wrap,
  textarea: wrap,
  richtext: wrap,
};
