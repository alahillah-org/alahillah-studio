// The catalog editors as an owner sees them (P1-08 portal harness). The browser test signs an
// owner in on the local stack and leaves the session's tokens in sessionStorage under SESSION_KEY;
// the company is the owner's membership, so RLS decides everything else. The language comes from
// `?locale=ar`; `?company=<id>` points the editors at another company, which is how the test shows
// a cross-company attempt failing at RLS. Test-only: the real portal screens are P1-14's.
import { createBrowserClient, type DataClient } from "@alahillah/data";
import { directionOf, intlLocale, isLocale, type AppMessages, type Locale } from "@alahillah/i18n";
import arCatalog from "@alahillah/i18n/messages/ar/catalog.json";
import arCommon from "@alahillah/i18n/messages/ar/common.json";
import enCatalog from "@alahillah/i18n/messages/en/catalog.json";
import enCommon from "@alahillah/i18n/messages/en/common.json";
import { CatalogEditor } from "@alahillah/ui/catalog";
import { UiLocaleProvider } from "@alahillah/ui/components/direction";
import { Toaster } from "@alahillah/ui/components/sonner";
import { useEffect, useState } from "react";
import { IntlProvider, useTranslations } from "use-intl";

export const SESSION_KEY = "portal-harness:session";

const MESSAGES = {
  en: { common: enCommon, catalog: enCatalog },
  ar: { common: arCommon, catalog: arCatalog },
} satisfies Record<Locale, Pick<AppMessages, "common" | "catalog">>;

type Load =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; client: DataClient; companyId: string };

async function ownerCatalog(): Promise<{ client: DataClient; companyId: string }> {
  const url = import.meta.env.VITE_SUPABASE_URL ?? "";
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";
  const saved = sessionStorage.getItem(SESSION_KEY);
  if (!saved) throw new Error("No owner session: the test signs one in first.");
  const tokens = JSON.parse(saved) as { access_token: string; refresh_token: string };
  const client = createBrowserClient(url, key, {
    persistSession: false,
    storageKey: "portal-harness",
  });
  const session = await client.auth.setSession(tokens);
  if (session.error) throw session.error;
  const other = new URLSearchParams(window.location.search).get("company");
  if (other) return { client, companyId: other };
  const membership = await client.from("memberships").select("company_id").limit(1).single();
  if (membership.error) throw membership.error;
  return { client, companyId: membership.data.company_id };
}

function Catalog() {
  const t = useTranslations("catalog");
  const [load, setLoad] = useState<Load>({ status: "loading" });
  useEffect(() => {
    ownerCatalog().then(
      (ready) => setLoad({ status: "ready", ...ready }),
      (error: unknown) =>
        setLoad({
          status: "error",
          message: error instanceof Error ? error.message : String(error),
        }),
    );
  }, []);
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      {load.status === "loading" ? <p role="status">{t("loading")}</p> : null}
      {load.status === "error" ? (
        <p role="alert" className="text-destructive">
          {load.message}
        </p>
      ) : null}
      {load.status === "ready" ? (
        <CatalogEditor client={load.client} companyId={load.companyId} />
      ) : null}
    </main>
  );
}

/** The language asked for with `?locale=`, set on <html lang dir> before the first render. */
export function harnessLocale(): Locale {
  const requested = new URLSearchParams(window.location.search).get("locale") ?? "en";
  const locale: Locale = isLocale(requested) ? requested : "en";
  document.documentElement.lang = locale;
  document.documentElement.dir = directionOf(locale);
  return locale;
}

export function CatalogHarness({ locale }: { locale: Locale }) {
  return (
    <IntlProvider
      locale={intlLocale(locale)}
      messages={MESSAGES[locale]}
      timeZone="Asia/Dubai"
      onError={(error) => {
        throw error;
      }}
    >
      <UiLocaleProvider locale={locale}>
        <Catalog />
        <Toaster />
      </UiLocaleProvider>
    </IntlProvider>
  );
}
