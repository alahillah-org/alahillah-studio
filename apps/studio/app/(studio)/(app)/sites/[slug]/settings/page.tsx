"use client";

// Site settings (P1-07): profile, theme, modules, languages and domains of one site, written through
// the engine writer (validated; invalid module combinations are refused with the reason).
import {
  FONT_PAIR_IDS,
  BUTTON_STYLES,
  DENSITIES,
  FLOATING_CONTACT_MODES,
  RADII,
  SHADOWS,
  THEME_PRESETS,
  themeContrastProblems,
  themeToCssVariables,
  themeValues,
  type SiteFile,
  type ThemePreset,
} from "@alahillah/engine";
import { describeModuleIssue, MODULE_KEYS, MODULES, validateModules } from "@alahillah/modules";
import { Button } from "@alahillah/ui/components/button";
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@alahillah/ui/components/field";
import { Input } from "@alahillah/ui/components/input";
import { useTranslations } from "next-intl";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type CSSProperties } from "react";
import { runAction } from "../../../../../../lib/browser/run-action";
import { loadSettingsAction, saveSettingsAction } from "../../../actions";

const SELECT = "h-9 w-full rounded-md border bg-transparent px-2 text-sm";

function SettingsForm() {
  const t = useTranslations("studio.settings");
  const slug = String(useParams<{ slug: string }>().slug);
  const created = useSearchParams().get("created") === "1";
  const [site, setSite] = useState<SiteFile | null>(null);
  const [owners, setOwners] = useState(0);
  const [message, setMessage] = useState<{
    kind: "error" | "saved";
    text: string;
    problems?: string[];
  } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const result = await runAction((token) => loadSettingsAction(token, slug));
      if (result.ok) {
        setSite(result.data.site);
        setOwners(result.data.owners);
      } else setMessage({ kind: "error", text: result.error, problems: result.problems ?? [] });
    })();
  }, [slug]);

  if (!site) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-8">
        {message ? (
          <p role="alert" className="text-destructive">
            {message.text}
          </p>
        ) : (
          <p role="status">{t("loading")}</p>
        )}
      </main>
    );
  }

  const update = (change: (draft: SiteFile) => SiteFile) =>
    setSite((previous) => (previous ? change(previous) : previous));
  const profile = site.profile;
  const values = site.theme.values;
  const moduleIssues = validateModules(site.modules).map(describeModuleIssue);
  const contrast = themeContrastProblems(values);

  const save = async () => {
    setBusy(true);
    setMessage(null);
    // Blank lines in the domains box are not domains.
    const cleaned = {
      ...site,
      domains: { ...site.domains, production: site.domains.production.filter(Boolean) },
    };
    const result = await runAction((token) => saveSettingsAction(token, slug, cleaned));
    setBusy(false);
    setMessage(
      result.ok
        ? { kind: "saved", text: result.data.written.length > 0 ? t("saved") : t("unchanged") }
        : { kind: "error", text: result.error, problems: result.problems ?? [] },
    );
  };

  const optional = (value: string) => (value.trim() === "" ? undefined : value.trim());

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-6 py-8">
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground font-mono text-sm" dir="ltr">
          sites/{slug}
        </p>
        {created ? (
          <p role="status" className="mt-2 text-sm">
            {t("created")}
          </p>
        ) : null}
      </div>

      <FieldSet>
        <FieldLegend>{t("profile")}</FieldLegend>
        <FieldGroup className="grid gap-4 sm:grid-cols-2">
          {(["en", "ar"] as const).map((locale) => (
            <Field key={locale}>
              <FieldLabel htmlFor={`name-${locale}`}>
                {t(locale === "en" ? "nameEn" : "nameAr")}
              </FieldLabel>
              <Input
                id={`name-${locale}`}
                lang={locale}
                dir={locale === "ar" ? "rtl" : "ltr"}
                value={profile.name[locale] ?? ""}
                onChange={(event) =>
                  update((draft) => ({
                    ...draft,
                    profile: {
                      ...draft.profile,
                      name: { ...draft.profile.name, [locale]: event.target.value },
                    },
                  }))
                }
              />
            </Field>
          ))}
          {(["phone", "whatsapp", "email"] as const).map((key) => (
            <Field key={key}>
              <FieldLabel htmlFor={key}>{t(key)}</FieldLabel>
              <Input
                id={key}
                dir="ltr"
                type={key === "email" ? "email" : "tel"}
                value={profile[key] ?? ""}
                onChange={(event) =>
                  update((draft) => {
                    const { [key]: _old, ...rest } = draft.profile;
                    const value = optional(event.target.value);
                    return {
                      ...draft,
                      profile: value === undefined ? rest : { ...rest, [key]: value },
                    } as SiteFile;
                  })
                }
              />
            </Field>
          ))}
        </FieldGroup>
      </FieldSet>

      <FieldSet>
        <FieldLegend>{t("theme")}</FieldLegend>
        <FieldGroup className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="preset">{t("preset")}</FieldLabel>
            <select
              id="preset"
              className={SELECT}
              value={site.theme.preset}
              onChange={(event) => {
                const preset = event.target.value as ThemePreset;
                update((draft) => ({
                  ...draft,
                  theme: { ...draft.theme, preset, values: { ...THEME_PRESETS[preset] } },
                }));
              }}
            >
              {Object.keys(THEME_PRESETS).map((preset) => (
                <option key={preset} value={preset}>
                  {preset}
                </option>
              ))}
            </select>
          </Field>
          {(["primary", "accent"] as const).map((key) => (
            <Field key={key}>
              <FieldLabel htmlFor={key}>{t(key)}</FieldLabel>
              <div className="flex gap-2">
                <input
                  id={key}
                  type="color"
                  value={values[key]}
                  onChange={(event) =>
                    update((draft) => ({
                      ...draft,
                      theme: {
                        ...draft.theme,
                        values: { ...draft.theme.values, [key]: event.target.value.toUpperCase() },
                      },
                    }))
                  }
                  className="h-9 w-12 rounded border"
                />
                <code dir="ltr" className="self-center text-sm">
                  {values[key]}
                </code>
              </div>
            </Field>
          ))}
          <Field>
            <FieldLabel htmlFor="fontPair">{t("fontPair")}</FieldLabel>
            <select
              id="fontPair"
              className={SELECT}
              value={values.fontPair}
              onChange={(event) =>
                update((draft) => ({
                  ...draft,
                  theme: {
                    ...draft.theme,
                    values: {
                      ...draft.theme.values,
                      fontPair: event.target.value as typeof values.fontPair,
                    },
                  },
                }))
              }
            >
              {FONT_PAIR_IDS.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </Field>
          <Field>
            <FieldLabel htmlFor="radius">{t("radius")}</FieldLabel>
            <select
              id="radius"
              className={SELECT}
              value={values.radius}
              onChange={(event) =>
                update((draft) => ({
                  ...draft,
                  theme: {
                    ...draft.theme,
                    values: {
                      ...draft.theme.values,
                      radius: event.target.value as typeof values.radius,
                    },
                  },
                }))
              }
            >
              {Object.keys(RADII).map((radius) => (
                <option key={radius} value={radius}>
                  {radius}
                </option>
              ))}
            </select>
          </Field>
          {/* Optional tokens (P1-19): "Default" stores nothing, so the site keeps its look. */}
          {(
            [
              ["buttonStyle", Object.keys(BUTTON_STYLES)],
              ["density", Object.keys(DENSITIES)],
              ["shadow", Object.keys(SHADOWS)],
            ] as const
          ).map(([key, options]) => (
            <Field key={key}>
              <FieldLabel htmlFor={key}>{t(key)}</FieldLabel>
              <select
                id={key}
                className={SELECT}
                value={values[key] ?? ""}
                onChange={(event) =>
                  update((draft) => {
                    const { [key]: _old, ...rest } = draft.theme.values;
                    const chosen = event.target.value;
                    // Through the schema: only a listed value is kept, and it stays typed.
                    const next = themeValues.safeParse(chosen ? { ...rest, [key]: chosen } : rest);
                    return next.success
                      ? { ...draft, theme: { ...draft.theme, values: next.data } }
                      : draft;
                  })
                }
              >
                <option value="">{t("tokenDefault")}</option>
                {options.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </Field>
          ))}
          <Field>
            <FieldLabel htmlFor="floatingContact">{t("floatingContact")}</FieldLabel>
            <select
              id="floatingContact"
              className={SELECT}
              value={site.floatingContact ?? ""}
              onChange={(event) =>
                update((draft) => {
                  const { floatingContact: _old, ...rest } = draft;
                  const chosen = event.target.value as (typeof FLOATING_CONTACT_MODES)[number] | "";
                  return chosen ? { ...rest, floatingContact: chosen } : rest;
                })
              }
            >
              <option value="">{t("floatingOff")}</option>
              {FLOATING_CONTACT_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {t(`floating.${mode}`)}
                </option>
              ))}
            </select>
          </Field>
        </FieldGroup>
        {/* Live preview with the theme's own variables (as sections use them). */}
        <div
          data-testid="theme-swatch"
          style={themeToCssVariables(values) as CSSProperties}
          className="flex flex-wrap items-center gap-3 rounded-lg border p-4"
        >
          <span className="rounded-(--radius) bg-(--color-primary) px-4 py-2 font-semibold text-(--color-on-primary)">
            {t("sampleButton")}
          </span>
          <span className="rounded-(--radius) bg-(--color-accent) px-4 py-2 font-semibold text-(--color-on-accent)">
            {t("sampleAccent")}
          </span>
          <span className="font-semibold text-(--color-primary)">{t("sampleLink")}</span>
        </div>
        {contrast.length > 0 ? (
          <ul role="alert" className="text-destructive list-disc ps-5 text-sm" dir="ltr">
            {contrast.map((problem) => (
              <li key={problem}>
                <bdi>{problem}</bdi>
              </li>
            ))}
          </ul>
        ) : null}
      </FieldSet>

      <FieldSet>
        <FieldLegend>{t("modules")}</FieldLegend>
        <div className="grid gap-2 sm:grid-cols-2">
          {MODULE_KEYS.map((key) => {
            const definition = MODULES[key];
            const on = definition.alwaysOn === true || site.modules[key]?.enabled === true;
            return (
              <label key={key} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={on}
                  disabled={definition.alwaysOn === true}
                  onChange={(event) =>
                    update((draft) => ({
                      ...draft,
                      modules: { ...draft.modules, [key]: { enabled: event.target.checked } },
                    }))
                  }
                />
                {definition.messages.en["name"]}
              </label>
            );
          })}
        </div>
        {moduleIssues.length > 0 ? (
          <ul
            role="alert"
            data-testid="module-issues"
            className="text-destructive list-disc ps-5 text-sm"
          >
            {moduleIssues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        ) : null}
      </FieldSet>

      <FieldSet>
        <FieldLegend>{t("languages")}</FieldLegend>
        <FieldGroup className="grid gap-4 sm:grid-cols-3">
          <Field>
            <FieldLabel htmlFor="defaultLocale">{t("defaultLocale")}</FieldLabel>
            <select
              id="defaultLocale"
              className={SELECT}
              value={site.locales.default}
              onChange={(event) =>
                update((draft) => ({
                  ...draft,
                  locales: { ...draft.locales, default: event.target.value as "en" | "ar" },
                }))
              }
            >
              <option value="en">{t("english")}</option>
              <option value="ar">{t("arabic")}</option>
            </select>
          </Field>
          {(["en", "ar"] as const).map((locale) => (
            <Field key={locale}>
              <FieldLabel htmlFor={`status-${locale}`}>
                {t(locale === "en" ? "englishStatus" : "arabicStatus")}
              </FieldLabel>
              <select
                id={`status-${locale}`}
                className={SELECT}
                value={site.locales[locale].status}
                onChange={(event) =>
                  update((draft) => ({
                    ...draft,
                    locales: {
                      ...draft.locales,
                      [locale]: {
                        ...draft.locales[locale],
                        status: event.target.value as "draft" | "ready",
                      },
                    },
                  }))
                }
              >
                <option value="draft">{t("draft")}</option>
                <option value="ready">{t("ready")}</option>
              </select>
            </Field>
          ))}
        </FieldGroup>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={site.locales.ar.reviewed}
            onChange={(event) =>
              update((draft) => ({
                ...draft,
                locales: {
                  ...draft.locales,
                  ar: { ...draft.locales.ar, reviewed: event.target.checked },
                },
              }))
            }
          />
          {t("arabicReviewed")}
        </label>
      </FieldSet>

      <FieldSet>
        <FieldLegend>{t("domains")}</FieldLegend>
        <Field>
          <FieldLabel htmlFor="domains">{t("domainsHelp")}</FieldLabel>
          <textarea
            id="domains"
            dir="ltr"
            rows={3}
            className="w-full rounded-md border bg-transparent p-2 font-mono text-sm"
            value={site.domains.production.join("\n")}
            onChange={(event) => {
              const production = event.target.value
                .split("\n")
                .map((line) => line.trim().toLowerCase());
              update((draft) => ({
                ...draft,
                domains: {
                  production,
                  canonical:
                    draft.domains.canonical && production.includes(draft.domains.canonical)
                      ? draft.domains.canonical
                      : null,
                },
              }));
            }}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="canonical">{t("canonical")}</FieldLabel>
          <select
            id="canonical"
            className={SELECT}
            value={site.domains.canonical ?? ""}
            onChange={(event) =>
              update((draft) => ({
                ...draft,
                domains: { ...draft.domains, canonical: event.target.value || null },
              }))
            }
          >
            <option value="">{t("noCanonical")}</option>
            {site.domains.production.filter(Boolean).map((host) => (
              <option key={host} value={host}>
                {host}
              </option>
            ))}
          </select>
        </Field>
      </FieldSet>

      <FieldSet>
        <FieldLegend>{t("notifications")}</FieldLegend>
        <p className="text-sm">{t("notificationsBody", { owners })}</p>
      </FieldSet>

      {message ? (
        <div
          role={message.kind === "error" ? "alert" : "status"}
          className={message.kind === "error" ? "text-destructive text-sm" : "text-sm"}
        >
          <p>{message.text}</p>
          {message.problems && message.problems.length > 0 ? (
            <ul className="list-disc ps-5 [overflow-wrap:anywhere]" dir="ltr">
              {message.problems.map((problem) => (
                <li key={problem}>
                  <bdi>{problem}</bdi>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <Button onClick={() => void save()} disabled={busy}>
        {busy ? t("saving") : t("save")}
      </Button>
    </main>
  );
}

export default function SettingsPage() {
  return (
    <Suspense>
      <SettingsForm />
    </Suspense>
  );
}
