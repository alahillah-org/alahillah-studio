// The portal's frame: header (language, account menu), the bottom tab bar (thumb reach on phones),
// the offline and update banners, and the company switcher.
import type { DataClient } from "@alahillah/data";
import type { Locale } from "@alahillah/i18n";
import { Badge } from "@alahillah/ui/components/badge";
import { Button } from "@alahillah/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@alahillah/ui/components/dialog";
import { toast } from "@alahillah/ui/components/sonner";
import { cn } from "@alahillah/ui/lib/utils";
import type { Session } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { CircleUser, Inbox, LayoutList, Tags, WifiOff } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { useTranslations } from "use-intl";
import { applyUpdate, useUpdateReady } from "../pwa/register";
import { useOnline } from "../pwa/online";
import { isolateLtr } from "../requests/contact";
import { companyName, type Company } from "./company";
import { Link, navigate } from "./navigation";
import { HOME, tabOf, type Route } from "./route";
import { signOut } from "./session";

// "How My Business works" in the account menu reopens the tour, which lives in the workspace.
let helpOpen = false;
const helpListeners = new Set<() => void>();
const setHelp = (open: boolean) => {
  helpOpen = open;
  for (const listener of helpListeners) listener();
};
export function useHelp() {
  const open = useSyncExternalStore(
    (listener) => {
      helpListeners.add(listener);
      return () => helpListeners.delete(listener);
    },
    () => helpOpen,
  );
  return { open, close: () => setHelp(false) };
}

export function Header({
  locale,
  onSwitchLocale,
  client,
  session,
}: {
  locale: Locale;
  onSwitchLocale: (locale: Locale) => void;
  client: DataClient | null;
  session: Session | null;
}) {
  const t = useTranslations("portal");
  const common = useTranslations("common");
  const other: Locale = locale === "en" ? "ar" : "en";
  return (
    <header className="bg-card sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-2">
        <p className="text-lg font-semibold">{t("appName")}</p>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            lang={other}
            className="h-11 px-3"
            onClick={() => onSwitchLocale(other)}
          >
            {common(`language.${other}`)}
          </Button>
          {session && client ? <AccountMenu client={client} /> : null}
        </div>
      </div>
    </header>
  );
}

function AccountMenu({ client }: { client: DataClient }) {
  const t = useTranslations("portal.account");
  const queries = useQueryClient();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function leave(scope: "local" | "global") {
    setBusy(true);
    const result = await signOut(client, queries, scope);
    setBusy(false);
    if (result === "partial") toast.error(t("signOutEverywhereFailed"));
    setOpen(false);
    setConfirming(false);
    navigate(HOME, { replace: true });
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        className="h-11 gap-2 px-3"
        onClick={() => setOpen(true)}
      >
        <CircleUser aria-hidden className="size-5" />
        <span className="max-sm:sr-only">{t("menu")}</span>
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setConfirming(false);
        }}
      >
        <DialogContent className="max-w-sm">
          {confirming ? (
            <>
              <DialogHeader>
                <DialogTitle>{t("signOutEverywhereTitle")}</DialogTitle>
                <DialogDescription>{t("signOutEverywhereBody")}</DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11"
                  onClick={() => setConfirming(false)}
                >
                  {t("cancel")}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  className="h-11"
                  disabled={busy}
                  onClick={() => void leave("global")}
                >
                  {t("signOutEverywhere")}
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>{t("menu")}</DialogTitle>
              </DialogHeader>
              <div className="grid gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 justify-start"
                  onClick={() => {
                    setOpen(false);
                    setHelp(true);
                  }}
                >
                  {t("help")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 justify-start"
                  disabled={busy}
                  onClick={() => void leave("local")}
                >
                  {t("signOut")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive h-11 justify-start"
                  onClick={() => setConfirming(true)}
                >
                  {t("signOutEverywhere")}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

const TABS = [
  { key: "requests", route: HOME, icon: Inbox },
  { key: "services", route: { name: "services" }, icon: LayoutList },
  { key: "categories", route: { name: "categories" }, icon: Tags },
] as const satisfies readonly { key: string; route: Route; icon: unknown }[];

export function TabBar({ route }: { route: Route }) {
  const t = useTranslations("portal.nav");
  const current = tabOf(route);
  return (
    <nav
      aria-label={t("label")}
      className="bg-card fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto grid max-w-3xl grid-cols-3">
        {TABS.map(({ key, route: to, icon: Icon }) => (
          <li key={key}>
            <Link
              to={to}
              aria-current={current === key ? "page" : undefined}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center gap-0.5 px-2 text-[0.8125rem] leading-snug font-medium",
                "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset",
                current === key ? "text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon aria-hidden className="size-5" />
              {t(key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Signed out there is nothing to look around in: the message says to connect instead. */
export function OfflineBanner({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations("portal.offline");
  const online = useOnline();
  if (online) return null;
  return (
    <div
      role="status"
      data-testid="offline-banner"
      className="flex items-center justify-center gap-2 bg-amber-100 px-4 py-2 text-sm text-amber-950 dark:bg-amber-900 dark:text-amber-50"
    >
      <WifiOff aria-hidden className="size-4 shrink-0" />
      <p>{signedIn ? t("banner") : t("shell")}</p>
    </div>
  );
}

export function UpdateBanner() {
  const t = useTranslations("portal.update");
  const ready = useUpdateReady();
  if (!ready) return null;
  return (
    <div
      role="status"
      className="bg-primary text-primary-foreground flex flex-wrap items-center justify-center gap-3 px-4 py-2 text-sm"
    >
      <p>{t("ready")}</p>
      <Button type="button" variant="secondary" className="h-11" onClick={applyUpdate}>
        {t("reload")}
      </Button>
    </div>
  );
}

export function CompanySwitcher({
  companies,
  current,
  locale,
  agencyView,
  onChange,
}: {
  companies: Company[];
  current: Company;
  locale: Locale;
  agencyView: boolean;
  onChange: (id: string) => void;
}) {
  const t = useTranslations("portal.company");
  // A native select: the phone's own picker, searchable by typing, for one or hundreds of names.
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor="company" className="text-sm font-medium">
        {t("label")}
      </label>
      <select
        id="company"
        value={current.id}
        onChange={(event) => onChange(event.target.value)}
        className="border-input bg-background focus-visible:ring-ring h-11 min-w-0 flex-1 rounded-md border px-3 text-base focus-visible:ring-2 focus-visible:outline-none"
      >
        {companies.map((company) => (
          <option key={company.id} value={company.id}>
            {companyName(company, locale) ??
              // Staff see the gap rather than the English name: the slug, isolated, and a marker.
              t("missingArabicName", { slug: isolateLtr(company.slug) })}
          </option>
        ))}
      </select>
      {agencyView ? <Badge variant="outline">{t("agencyView")}</Badge> : null}
    </div>
  );
}
