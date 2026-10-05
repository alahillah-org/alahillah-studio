// The owner's services and the website status (P0-05 spike; P1-14 builds the real Services tab).
// Owners edit data, never design. Every save shows success or failure; the status banner polls
// the site row so "Changes saved" → "Updating…" → "Website up to date" follows the release.
import { formatDate, type Locale } from "@alahillah/i18n";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "use-intl";
import {
  parseServices,
  parseSite,
  siteStatus,
  toLocalizedName,
  type ServiceRow,
  type SiteRow,
} from "./model";

const POLL_MS = 5_000;
const SITE_COLUMNS =
  "id, live_release_id, changes_pending_since, catalog_version, build_catalog_version, last_build_status, last_build_status_at";

const field =
  "mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-base focus:border-sky-700 focus:ring-2 focus:ring-sky-700 focus:outline-none";
const primary =
  "rounded-md bg-sky-800 px-4 py-2 font-medium text-white hover:bg-sky-900 focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60";

type Load =
  | { state: "loading" }
  | { state: "error" }
  | { state: "no-company" }
  | { state: "ready"; companyId: string; services: ServiceRow[] };

export function Services({
  supabase,
  userId,
  locale,
}: {
  supabase: SupabaseClient;
  userId: string;
  locale: Locale;
}) {
  const t = useTranslations("portal");
  const common = useTranslations("common");
  const [load, setLoad] = useState<Load>({ state: "loading" });
  // undefined until the first answer; null when the site could not be read.
  const [site, setSite] = useState<SiteRow | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      // The signed-in user's own memberships (members can see their colleagues' rows too). The
      // spike shows one company, the same one every time; P1-14 adds a company switcher.
      const membership = await supabase
        .from("memberships")
        .select("company_id")
        .eq("user_id", userId)
        .order("company_id")
        .limit(1);
      if (cancelled) return;
      const rows: unknown = membership.data;
      const first: unknown = Array.isArray(rows) ? rows[0] : undefined;
      if (membership.error) return setLoad({ state: "error" });
      if (typeof first !== "object" || first === null || !("company_id" in first)) {
        return setLoad({ state: "no-company" });
      }
      const companyId = String(first.company_id);
      const services = await supabase
        .from("services")
        .select("id, name, sort")
        .eq("company_id", companyId)
        .is("deleted_at", null)
        .order("sort")
        .order("id");
      if (cancelled) return;
      if (services.error) return setLoad({ state: "error" });
      const list: unknown = services.data;
      setLoad({ state: "ready", companyId, services: parseServices(list) });
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [supabase, userId]);

  const companyId = load.state === "ready" ? load.companyId : null;

  // Bumped after a save, so the status shows the pending change at once.
  const [refreshes, setRefreshes] = useState(0);

  // Poll the site row while the page is visible; refresh at once when it becomes visible again.
  useEffect(() => {
    if (!companyId) return;
    let cancelled = false;
    async function refresh() {
      const { data, error } = await supabase
        .from("sites")
        .select(SITE_COLUMNS)
        .eq("company_id", companyId)
        .limit(1)
        .maybeSingle();
      const row: unknown = data;
      if (!cancelled) setSite(error ? null : parseSite(row));
    }
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [supabase, companyId, refreshes]);

  if (load.state === "loading") return <p>{common("loading")}</p>;
  if (load.state === "error") {
    return (
      <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-red-800">
        {t("errors.network")}
      </p>
    );
  }
  if (load.state === "no-company") return <p>{t("services.noCompany")}</p>;

  return (
    <div className="space-y-6">
      <StatusBanner site={site} locale={locale} />
      <section aria-labelledby="services-title" className="space-y-4">
        <h2 id="services-title" className="text-xl font-semibold">
          {t("services.title")}
        </h2>
        {load.services.length === 0 ? <p>{t("services.empty")}</p> : null}
        <ul className="space-y-4">
          {load.services.map((service) => (
            <li key={service.id}>
              <ServiceEditor
                supabase={supabase}
                service={service}
                locale={locale}
                onSaved={() => setRefreshes((n) => n + 1)}
              />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function StatusBanner({ site, locale }: { site: SiteRow | null | undefined; locale: Locale }) {
  const t = useTranslations("portal.status");
  const common = useTranslations("common");
  if (site === undefined) {
    return <p className="rounded-md border border-neutral-200 px-4 py-3">{common("loading")}</p>;
  }
  const status = siteStatus(site);
  const tone = {
    updated: "bg-green-50 text-green-900 border-green-200",
    pending: "bg-amber-50 text-amber-900 border-amber-200",
    updating: "bg-sky-50 text-sky-900 border-sky-200",
    failed: "bg-red-50 text-red-900 border-red-200",
    unpublished: "bg-neutral-100 text-neutral-800 border-neutral-200",
    unknown: "bg-neutral-100 text-neutral-800 border-neutral-200",
  }[status.kind];
  let text: string;
  switch (status.kind) {
    case "updated":
      text = t("updated", {
        when: formatDate(status.at, locale, { dateStyle: "medium", timeStyle: "short" }),
      });
      break;
    case "pending":
      text = t("pending");
      break;
    case "updating":
      text = t("updating");
      break;
    case "failed":
      text = status.retryPending ? `${t("failed")} ${t("failedRetry")}` : t("failed");
      break;
    case "unpublished":
      text = t("unpublished");
      break;
    case "unknown":
      text = t("unknown");
      break;
  }
  return (
    <p
      role="status"
      aria-live="polite"
      data-status={status.kind}
      className={`rounded-md border px-4 py-3 ${tone}`}
    >
      {text}
    </p>
  );
}

const FIELD_LANGUAGES = { en: "ltr", ar: "rtl" } as const;

function ServiceEditor({
  supabase,
  service,
  locale,
  onSaved,
}: {
  supabase: SupabaseClient;
  service: ServiceRow;
  locale: Locale;
  onSaved: () => void;
}) {
  const t = useTranslations("portal.services");
  const [names, setNames] = useState({ en: service.name.en ?? "", ar: service.name.ar ?? "" });
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed" | "invalid">("idle");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const name = toLocalizedName(names.en, names.ar);
    if (!name) {
      setState("invalid");
      return;
    }
    setState("saving");
    // `.select()` returns the updated row: zero rows means RLS refused it, so it is not "saved".
    const { data, error } = await supabase
      .from("services")
      .update({ name })
      .eq("id", service.id)
      .select("id");
    const rows: unknown = data;
    if (error || !Array.isArray(rows) || rows.length !== 1) {
      setState("failed");
      return;
    }
    setState("saved");
    onSaved();
  }

  // The active language's field comes first. A name only identifies the form for assistive
  // technology here (the editor, not the published site), so either language will do.
  const order = locale === "ar" ? (["ar", "en"] as const) : (["en", "ar"] as const);
  const label = names[locale].trim() || names.en.trim() || names.ar.trim();
  const id = (lang: "en" | "ar") => `service-${service.id}-${lang}`;
  return (
    <form
      onSubmit={onSubmit}
      aria-label={t("form", { name: label })}
      className="space-y-3 rounded-lg bg-white p-4 shadow-sm"
      data-service-id={service.id}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {order.map((lang) => (
          <label key={lang} htmlFor={id(lang)} className="block">
            <span className="font-medium">
              {lang === "en" ? t("nameEnglish") : t("nameArabic")}
            </span>
            <input
              id={id(lang)}
              lang={lang}
              dir={FIELD_LANGUAGES[lang]}
              aria-describedby={names[lang].trim() ? undefined : `${id(lang)}-missing`}
              className={`${field} text-start`}
              value={names[lang]}
              onChange={(e) => {
                const value = e.target.value;
                setNames((current) => ({ ...current, [lang]: value }));
                setState("idle");
              }}
            />
          </label>
        ))}
      </div>
      {order.map((lang) =>
        names[lang].trim() ? null : (
          <p key={lang} id={`${id(lang)}-missing`} className="text-sm text-amber-800">
            {lang === "en" ? t("englishMissing") : t("arabicMissing")}
          </p>
        ),
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={primary} disabled={state === "saving"}>
          {state === "saving" ? t("saving") : t("save")}
        </button>
        <span aria-live="polite" className="text-sm">
          {state === "saved" ? <span className="text-green-800">{t("saved")}</span> : null}
          {state === "failed" ? <span className="text-red-800">{t("saveFailed")}</span> : null}
          {state === "invalid" ? <span className="text-red-800">{t("nameRequired")}</span> : null}
        </span>
      </div>
    </form>
  );
}
