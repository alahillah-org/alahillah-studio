// "Updating your website…" → "Website updated at …" (or "Update failed; our team has been
// notified"), from the company's site row. Polls every 5 seconds while a change is on its way and
// every minute otherwise; TanStack Query pauses polling while offline or in a background tab.
import type { DataClient } from "@alahillah/data";
import type { Locale } from "@alahillah/i18n";
import { cn } from "@alahillah/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { formatWhen } from "../requests/time";
import { useNow } from "../requests/use-now";
import { pollInterval, SITE_COLUMNS, siteStatus, type SiteRow } from "./status";

export const siteKey = (userId: string, companyId: string) => [userId, companyId, "site"];

export function SiteStatusBanner({
  client,
  userId,
  companyId,
  locale,
}: {
  client: DataClient;
  userId: string;
  companyId: string;
  locale: Locale;
}) {
  const t = useTranslations("portal.status");
  const now = useNow();
  const site = useQuery({
    queryKey: siteKey(userId, companyId),
    queryFn: async (): Promise<SiteRow | null> => {
      // One site per company in Phase 1; the oldest is the company's website.
      const { data, error } = await client
        .from("sites")
        .select(SITE_COLUMNS)
        .eq("company_id", companyId)
        .order("created_at")
        .limit(1);
      if (error) throw error;
      return data[0] ?? null;
    },
    refetchInterval: (query) => pollInterval(siteStatus(query.state.data ?? null)),
  });

  // No site yet, or the row can't be read right now: nothing to say (requests still work).
  if (!site.isSuccess) return null;
  const status = siteStatus(site.data);
  if (status.kind === "none") return null;

  const tone =
    status.kind === "failed"
      ? "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-50"
      : status.kind === "updated"
        ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-50"
        : "bg-muted";
  const icon =
    status.kind === "failed" ? (
      <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0" />
    ) : status.kind === "updated" ? (
      <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0" />
    ) : status.kind === "updating" || status.kind === "pending" ? (
      <Loader2 aria-hidden className="mt-0.5 size-5 shrink-0 motion-safe:animate-spin" />
    ) : null;

  let text: string;
  switch (status.kind) {
    case "updated": {
      const when = formatWhen(status.at, now, locale);
      text = t("updated", { when: `${when.relative} (${when.absolute})` });
      break;
    }
    case "failed":
      text = status.retryPending ? `${t("failed")} ${t("failedRetry")}` : t("failed");
      break;
    default:
      text = t(status.kind);
  }

  return (
    <section
      aria-label={t("title")}
      data-testid="site-status"
      data-status={status.kind}
      className={cn("flex items-start gap-2 rounded-lg border px-3 py-2 text-sm", tone)}
    >
      {icon}
      {/* Polite: the owner hears "Website updated" without losing their place. */}
      <p role="status">{text}</p>
    </section>
  );
}
