"use client";

import { serviceCategoryUpdate } from "@alahillah/data";
import { Button } from "@alahillah/ui/components/button";
import { useState, type FormEvent } from "react";
import { useTranslations } from "use-intl";
import { BilingualField } from "./bilingual-field.tsx";
import { formProblems, type FormProblem } from "./form-problems.ts";
import { textOf, type Category, type Localized } from "./use-catalog.ts";

/**
 * A category's name in English, Arabic or both, checked by the database's own rules first
 * (@alahillah/data serviceCategoryUpdate).
 */
export function CategoryForm({
  category,
  onSave,
  onCancel,
}: {
  category: Category | null;
  onSave: (name: Localized) => Promise<boolean>;
  onCancel: () => void;
}) {
  const t = useTranslations("catalog");
  const [name, setName] = useState<Localized>({
    en: textOf(category?.name, "en"),
    ar: textOf(category?.name, "ar"),
  });
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<FormProblem[]>([]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const checked = serviceCategoryUpdate.safeParse({ name });
    const found = checked.success ? [] : formProblems(checked.error.issues);
    setProblems(found);
    if (found.length > 0) return;
    setBusy(true);
    const saved = await onSave(name);
    setBusy(false);
    if (saved) onCancel();
  };
  return (
    <form
      onSubmit={(event) => void submit(event)}
      noValidate
      className="space-y-4 rounded-lg border p-4"
    >
      <h3 className="font-semibold">{category ? t("editCategory") : t("newCategory")}</h3>
      <BilingualField
        id={`category-${category?.id ?? "new"}-name`}
        label={t("fields.name")}
        value={name}
        maxLength={200}
        onChange={setName}
      />
      {problems.length > 0 ? (
        <ul role="alert" className="text-destructive list-disc ps-5 text-sm">
          {problems.map((problem) => (
            <li key={problem.kind}>{t(`problems.${problem.kind}`, { field: t("fields.name") })}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? t("saving") : t("save")}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
