"use client";

// "Save as template" (plan §14.2): only from a site with a published production release. The
// preview shows every file as it will be written (what the customer's details become) before
// anything is saved.
import { Button } from "@alahillah/ui/components/button";
import { Field, FieldGroup, FieldLabel } from "@alahillah/ui/components/field";
import { Input } from "@alahillah/ui/components/input";
import { useTranslations } from "next-intl";
import { useParams, useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { runAction } from "../../../../../../lib/browser/run-action";
import {
  previewTemplateAction,
  saveTemplateAction,
  type SaveTemplateForm,
  type TemplatePreview,
} from "../../../actions";

export default function SaveAsTemplatePage() {
  const t = useTranslations("studio.saveTemplate");
  const router = useRouter();
  const site = String(useParams<{ slug: string }>().slug);
  const form = useRef<HTMLFormElement>(null);
  const [preview, setPreview] = useState<TemplatePreview | null>(null);
  const [error, setError] = useState<{ text: string; problems: string[] } | null>(null);
  const [busy, setBusy] = useState(false);

  const read = (): SaveTemplateForm => {
    const data = new FormData(form.current ?? undefined);
    const value = (key: string) => String(data.get(key) ?? "");
    return {
      site,
      template: value("template"),
      category: value("category"),
      titleEn: value("titleEn"),
      titleAr: value("titleAr"),
      descriptionEn: value("descriptionEn"),
      descriptionAr: value("descriptionAr"),
    };
  };

  const showPreview = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await runAction((token) => previewTemplateAction(token, read()));
    setBusy(false);
    if (result.ok) setPreview(result.data);
    else setError({ text: result.error, problems: result.problems ?? [] });
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    const result = await runAction((token) => saveTemplateAction(token, read()));
    setBusy(false);
    if (result.ok) router.push(`/?saved=${result.data.template}`);
    else setError({ text: result.error, problems: result.problems ?? [] });
  };

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-6 py-8">
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground font-mono text-sm" dir="ltr">
          sites/{site}
        </p>
        <p className="mt-2 text-sm">{t("intro")}</p>
      </div>
      <form
        ref={form}
        onSubmit={(event) => void showPreview(event)}
        onChange={() => setPreview(null)}
        noValidate
      >
        <FieldGroup>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="template">{t("name")}</FieldLabel>
              <Input id="template" name="template" required maxLength={63} dir="ltr" />
            </Field>
            <Field>
              <FieldLabel htmlFor="category">{t("category")}</FieldLabel>
              <Input
                id="category"
                name="category"
                required
                maxLength={63}
                dir="ltr"
                placeholder="cleaning"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="titleEn">{t("titleEn")}</FieldLabel>
              <Input id="titleEn" name="titleEn" required lang="en" dir="ltr" />
            </Field>
            <Field>
              <FieldLabel htmlFor="titleAr">{t("titleAr")}</FieldLabel>
              <Input id="titleAr" name="titleAr" required lang="ar" dir="rtl" />
            </Field>
            <Field>
              <FieldLabel htmlFor="descriptionEn">{t("descriptionEn")}</FieldLabel>
              <Input id="descriptionEn" name="descriptionEn" required lang="en" dir="ltr" />
            </Field>
            <Field>
              <FieldLabel htmlFor="descriptionAr">{t("descriptionAr")}</FieldLabel>
              <Input id="descriptionAr" name="descriptionAr" required lang="ar" dir="rtl" />
            </Field>
          </div>
          <Button type="submit" variant="outline" disabled={busy}>
            {t("preview")}
          </Button>
        </FieldGroup>
      </form>
      {error ? (
        <div role="alert" className="text-destructive space-y-1 text-sm">
          <p>{error.text}</p>
          {error.problems.length > 0 ? (
            <ul className="list-disc ps-5 [overflow-wrap:anywhere]" dir="ltr">
              {error.problems.map((problem) => (
                <li key={problem}>
                  <bdi>{problem}</bdi>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {preview ? (
        <section aria-labelledby="preview-heading" className="space-y-4">
          <h2 id="preview-heading" className="text-lg font-semibold">
            {t("previewTitle")}
          </h2>
          {preview.findings.length > 0 ? (
            <div
              role="alert"
              data-testid="customer-data"
              className="border-destructive space-y-2 rounded-lg border p-3 text-sm"
            >
              <p className="text-destructive font-medium">{t("findingsTitle")}</p>
              <ul className="list-disc ps-5 [overflow-wrap:anywhere]" dir="ltr">
                {preview.findings.map((finding) => (
                  <li key={`${finding.file}:${finding.path}`}>
                    <code>{finding.file}</code> <code>{finding.path}</code>: “
                    <bdi>{finding.found}</bdi>”
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {preview.files.map(({ file, diff }) => (
            <details key={file} open={file === "site.json"} className="rounded-lg border">
              <summary className="cursor-pointer px-3 py-2 font-mono text-sm" dir="ltr">
                {file} (+{diff.filter((line) => line.kind === "added").length} −
                {diff.filter((line) => line.kind === "removed").length})
              </summary>
              <pre dir="ltr" className="max-h-96 overflow-auto border-t p-3 text-xs leading-5">
                {diff.map((line, index) => (
                  <div
                    key={index}
                    className={
                      line.kind === "added"
                        ? "bg-green-50 text-green-900"
                        : line.kind === "removed"
                          ? "bg-red-50 text-red-900"
                          : "text-muted-foreground"
                    }
                  >
                    {line.kind === "added" ? "+ " : line.kind === "removed" ? "- " : "  "}
                    <bdi>{line.text}</bdi>
                  </div>
                ))}
              </pre>
            </details>
          ))}
          <Button onClick={() => void save()} disabled={busy || preview.findings.length > 0}>
            {t("save")}
          </Button>
        </section>
      ) : null}
    </main>
  );
}
