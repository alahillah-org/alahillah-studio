// My Business portal (plan §16; P1-14): sign-in, then Requests, Services and Categories for one
// business at a time, with the website status above. Talks only to Supabase, with the publishable
// key and the user's session; RLS decides what each screen can read and change.
import type { DataClient } from "@alahillah/data";
import { directionOf, type Locale } from "@alahillah/i18n";
import { Toaster } from "@alahillah/ui/components/sonner";
import type { Session } from "@supabase/supabase-js";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "use-intl";
import { SignIn } from "../auth/SignIn";
import { StaffSignIn } from "../auth/StaffSignIn";
import { configError, supabase } from "../env";
import { MESSAGES, PortalIntl } from "../i18n";
import { Header, OfflineBanner, TabBar, UpdateBanner } from "./Shell";
import { forgetSignedInData, useSession } from "./session";
import { LOCALE_KEY, readStored, writeStored } from "./storage";
import { useRoute } from "./navigation";
import { Workspace } from "./Workspace";

function initialLocale(): Locale {
  return readStored(LOCALE_KEY) === "ar" ? "ar" : "en";
}

/** One client per page. Nothing is persisted: data lives in memory and goes with the session. */
function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 15_000, retry: 2, refetchOnWindowFocus: true },
      mutations: { retry: 0 },
    },
  });
}

export function App() {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [queries] = useState(createQueryClient);

  // Before the first paint, so a returning Arabic user never sees a left-to-right frame.
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = directionOf(locale);
    document.title = MESSAGES[locale].portal.documentTitle;
    // The installed app's name and language follow the chosen language (same manifest id).
    document
      .querySelector('link[rel="manifest"]')
      ?.setAttribute(
        "href",
        locale === "ar" ? "/manifest.ar.webmanifest" : "/manifest.webmanifest",
      );
    writeStored(LOCALE_KEY, locale);
  }, [locale]);

  return (
    <QueryClientProvider client={queries}>
      <PortalIntl locale={locale}>
        <Root locale={locale} onSwitchLocale={setLocale} client={supabase} />
        {/* Above the bottom tab bar (56 px plus the phone's safe area). */}
        <Toaster offset={80} mobileOffset={80} />
      </PortalIntl>
    </QueryClientProvider>
  );
}

function Root({
  locale,
  onSwitchLocale,
  client,
}: {
  locale: Locale;
  onSwitchLocale: (locale: Locale) => void;
  client: DataClient | null;
}) {
  const t = useTranslations("portal");
  const common = useTranslations("common");
  const session = useSession(client);
  const route = useRoute();
  useForgetOnUserChange(session);

  // The staff sign-in keeps its screen through the password step (an aal1 session) until the
  // authenticator code is verified; it then navigates home itself.
  const signedIn = session && route.name !== "staff" ? session : null;

  return (
    <div className="bg-background text-foreground flex min-h-dvh flex-col">
      <Header locale={locale} onSwitchLocale={onSwitchLocale} client={client} session={signedIn} />
      <UpdateBanner />
      <OfflineBanner signedIn={signedIn !== null} />
      <main
        id="main"
        className="mx-auto w-full max-w-3xl flex-1 px-4 pt-4 pb-[calc(5rem+env(safe-area-inset-bottom))]"
      >
        {!client ? (
          <p role="alert" className="bg-destructive/10 text-destructive rounded-md px-3 py-2">
            {t("configMissing")} <bdi dir="ltr">{configError}</bdi>
          </p>
        ) : session === undefined ? (
          <p role="status">{common("loading")}</p>
        ) : signedIn ? (
          <Workspace client={client} session={signedIn} route={route} locale={locale} />
        ) : route.name === "staff" ? (
          <StaffSignIn client={client} />
        ) : (
          <SignIn client={client} locale={locale} />
        )}
      </main>
      {signedIn ? <TabBar route={route} /> : null}
    </div>
  );
}

/**
 * Signing out in another tab, a session that expired, or a different user signing in: every
 * cached row of the previous user goes, whichever way it happened.
 */
function useForgetOnUserChange(session: Session | null | undefined) {
  const queries = useQueryClient();
  const previous = useRef<string | null | undefined>(undefined);
  const userId = session === undefined ? undefined : (session?.user.id ?? null);
  useEffect(() => {
    if (userId === undefined) return;
    // Only when a user's session ends or another user's begins: not on the first sign-in, whose
    // first loads have already started.
    if (typeof previous.current === "string" && previous.current !== userId) {
      void forgetSignedInData(queries);
    }
    previous.current = userId;
  }, [userId, queries]);
}
