// My Business portal: P0-05 spike page (sign in, edit service names, website status). P1-14
// builds the real portal. Talks only to Supabase, with the publishable key and the owner's session.
import { directionOf, type Locale } from "@alahillah/i18n";
import type { Session } from "@supabase/supabase-js";
import { useEffect, useLayoutEffect, useState } from "react";
import { useTranslations } from "use-intl";
import { MESSAGES, PortalIntl } from "./i18n";
import { Services } from "./Services";
import { SignIn } from "./SignIn";
import { supabase, supabaseUrl } from "./supabase";

const LOCALE_KEY = "portal.locale";

function initialLocale(): Locale {
  try {
    return localStorage.getItem(LOCALE_KEY) === "ar" ? "ar" : "en";
  } catch (_storageBlocked) {
    return "en"; // Private mode or blocked storage: the default language is fine.
  }
}

const button =
  "rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:outline-none";

export function App() {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  // undefined = not known yet (the stored session is being read).
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);

  // Before the first paint, so a returning Arabic user never sees a left-to-right frame.
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = directionOf(locale);
    document.title = MESSAGES[locale].portal.documentTitle;
    try {
      localStorage.setItem(LOCALE_KEY, locale);
    } catch (_storageBlocked) {
      // Not remembered across visits; the page still works.
    }
  }, [locale]);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <PortalIntl locale={locale}>
      <Shell locale={locale} onSwitchLocale={setLocale} session={session} />
    </PortalIntl>
  );
}

function Shell({
  locale,
  onSwitchLocale,
  session,
}: {
  locale: Locale;
  onSwitchLocale: (locale: Locale) => void;
  session: Session | null | undefined;
}) {
  const t = useTranslations("portal");
  const common = useTranslations("common");
  const other: Locale = locale === "en" ? "ar" : "en";

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-4 px-4 py-3">
          <h1 className="text-lg font-semibold">{t("appName")}</h1>
          <div className="flex items-center gap-2">
            <button
              type="button"
              lang={other}
              className={button}
              onClick={() => onSwitchLocale(other)}
            >
              {common(`language.${other}`)}
            </button>
            {session && supabase ? (
              <button
                type="button"
                className={button}
                // Local scope: sign out this device only (the default signs out every device).
                onClick={() => void supabase?.auth.signOut({ scope: "local" })}
              >
                {t("signOut")}
              </button>
            ) : null}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6">
        {!supabase ? (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-red-800">
            {t("configMissing")}
          </p>
        ) : session === undefined ? (
          <p>{common("loading")}</p>
        ) : session ? (
          <Services supabase={supabase} userId={session.user.id} locale={locale} />
        ) : (
          <SignIn supabase={supabase} supabaseUrl={supabaseUrl} locale={locale} />
        )}
      </main>
    </div>
  );
}
