"use client";

// "Use template" (plan §14.1): a new company and site from a template in one step.
import { WEBSITE_TYPES } from "@alahillah/modules";
import { Button } from "@alahillah/ui/components/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@alahillah/ui/components/field";
import { Input } from "@alahillah/ui/components/input";
import { useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { runAction } from "../../../../lib/browser/run-action";
import {
  libraryAction,
  createSiteAction,
  type LibraryItem,
  type UseTemplateForm,
} from "../actions";

const SELECT = "h-9 w-full rounded-md border bg-transparent px-2 text-sm";

function NewSiteForm() {
  const t = useTranslations("studio.newSite");
  const router = useRouter();
  const preselected = useSearchParams().get("template") ?? "";
  const [templates, setTemplates] = useState<LibraryItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const result = await runAction((token) => libraryAction(token));
      if (result.ok)
        setTemplates(
          result.data.filter((item) => item.kind === "templates" && item.problems.length === 0),
        );
      else setError(result.error);
    })();
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "");
    const input: UseTemplateForm = {
      template: value("template"),
      slug: value("slug"),
      nameEn: value("nameEn"),
      nameAr: value("nameAr"),
      websiteType: value("websiteType") as UseTemplateForm["websiteType"],
      defaultLocale: value("defaultLocale") as UseTemplateForm["defaultLocale"],
      phone: value("phone"),
      whatsapp: value("whatsapp"),
      email: value("email"),
    };
    setBusy(true);
    setError(null);
    setProblems([]);
    const result = await runAction((token) => createSiteAction(token, input));
    setBusy(false);
    if (result.ok) router.push(`/sites/${result.data.slug}/settings?created=1`);
    else {
      setError(result.error);
      setProblems(result.problems ?? []);
    }
  };

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-6 py-8">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <form onSubmit={(event) => void submit(event)} noValidate>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="template">{t("template")}</FieldLabel>
            <select
              id="template"
              name="template"
              required
              defaultValue={preselected}
              key={templates.length}
              className={SELECT}
            >
              <option value="" disabled>
                {t("chooseTemplate")}
              </option>
              {templates.map((item) => (
                <option key={item.name} value={item.name}>
                  {[item.title.en, item.title.ar].filter(Boolean).join(" · ") || item.name} (
                  {item.name})
                </option>
              ))}
            </select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="nameEn">{t("nameEn")}</FieldLabel>
              <Input id="nameEn" name="nameEn" required maxLength={200} lang="en" dir="ltr" />
            </Field>
            <Field>
              <FieldLabel htmlFor="nameAr">{t("nameAr")}</FieldLabel>
              <Input id="nameAr" name="nameAr" required maxLength={200} lang="ar" dir="rtl" />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="slug">{t("slug")}</FieldLabel>
            <Input
              id="slug"
              name="slug"
              required
              maxLength={63}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              dir="ltr"
            />
            <FieldDescription>{t("slugHelp")}</FieldDescription>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="websiteType">{t("websiteType")}</FieldLabel>
              <select
                id="websiteType"
                name="websiteType"
                defaultValue="services"
                className={SELECT}
              >
                {Object.entries(WEBSITE_TYPES).map(([key, type]) => (
                  <option key={key} value={key}>
                    {type.name.en}
                  </option>
                ))}
              </select>
            </Field>
            <Field>
              <FieldLabel htmlFor="defaultLocale">{t("defaultLocale")}</FieldLabel>
              <select id="defaultLocale" name="defaultLocale" defaultValue="en" className={SELECT}>
                <option value="en">{t("english")}</option>
                <option value="ar">{t("arabic")}</option>
              </select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field>
              <FieldLabel htmlFor="phone">{t("phone")}</FieldLabel>
              <Input id="phone" name="phone" type="tel" placeholder="+971 4 123 4567" dir="ltr" />
            </Field>
            <Field>
              <FieldLabel htmlFor="whatsapp">{t("whatsapp")}</FieldLabel>
              <Input
                id="whatsapp"
                name="whatsapp"
                type="tel"
                placeholder="+971 50 123 4567"
                dir="ltr"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="email">{t("email")}</FieldLabel>
              <Input id="email" name="email" type="email" dir="ltr" />
            </Field>
          </div>
          {error ? (
            <div role="alert" className="text-destructive space-y-1 text-sm">
              <p>{error}</p>
              {problems.length > 0 ? (
                <ul className="list-disc ps-5 [overflow-wrap:anywhere]" dir="ltr">
                  {problems.map((problem) => (
                    <li key={problem}>
                      <bdi>{problem}</bdi>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
          <Button type="submit" disabled={busy}>
            {busy ? t("creating") : t("create")}
          </Button>
        </FieldGroup>
      </form>
    </main>
  );
}

export default function NewSitePage() {
  return (
    <Suspense>
      <NewSiteForm />
    </Suspense>
  );
}
