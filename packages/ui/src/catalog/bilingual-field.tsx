"use client";

// One text in English and Arabic (ADR-0007). Under the Arabic input, the English text is shown as
// a read-only "EN: …" line, so whoever writes the Arabic sees what to translate. No machine
// translation in Phase 1 (ADR-0015).
import { useTranslations } from "use-intl";
import { Input } from "@alahillah/ui/components/input";
import { Label } from "@alahillah/ui/components/label";
import { Textarea } from "@alahillah/ui/components/textarea";
import { lacksArabicLetters } from "./arabic-text.ts";
import type { Localized } from "./use-catalog.ts";

export function BilingualField({
  id,
  label,
  value,
  onChange,
  multiline = false,
  help,
  maxLength,
}: {
  id: string;
  label: string;
  value: Localized;
  onChange: (value: Localized) => void;
  multiline?: boolean;
  help?: string | undefined;
  maxLength: number;
}) {
  const t = useTranslations("catalog");
  const english = value.en ?? "";
  const Control = multiline ? Textarea : Input;
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{label}</legend>
      {help ? <p className="text-muted-foreground text-sm">{help}</p> : null}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={`${id}-en`}>{t("english")}</Label>
          <Control
            id={`${id}-en`}
            // "Name (English)": the field as well as the language, so every input has its own name.
            aria-label={`${label} (${t("english")})`}
            lang="en"
            dir="ltr"
            value={english}
            maxLength={maxLength}
            onChange={(event) => onChange({ ...value, en: event.target.value })}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${id}-ar`}>{t("arabic")}</Label>
          <Control
            id={`${id}-ar`}
            aria-label={`${label} (${t("arabic")})`}
            lang="ar"
            dir="rtl"
            value={value.ar ?? ""}
            maxLength={maxLength}
            aria-describedby={
              lacksArabicLetters(value.ar)
                ? `${id}-ar-reference ${id}-ar-warning`
                : `${id}-ar-reference`
            }
            onChange={(event) => onChange({ ...value, ar: event.target.value })}
          />
          <p
            id={`${id}-ar-reference`}
            data-testid="en-reference"
            className="text-muted-foreground text-sm"
          >
            {english.trim()
              ? // Only the English text is isolated: the label around it follows the page direction.
                t.rich("enReference", {
                  text: english,
                  en: (chunks) => (
                    <bdi lang="en" dir="ltr" className="whitespace-pre-line">
                      {chunks}
                    </bdi>
                  ),
                })
              : t("enReferenceEmpty")}
          </p>
          {lacksArabicLetters(value.ar) ? (
            <p
              id={`${id}-ar-warning`}
              role="status"
              className="text-sm text-amber-800 dark:text-amber-300"
            >
              {t("arabicNoLetters")}
            </p>
          ) : null}
        </div>
      </div>
    </fieldset>
  );
}
