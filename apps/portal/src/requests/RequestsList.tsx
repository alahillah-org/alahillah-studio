// Requests tab: New / In progress / Done, newest first, each with its reference, name, type and
// when it arrived (Dubai time, relative and exact). Test submissions carry their TEST- reference
// and a badge, because a real and a test request can share a number (ADR-0014).
import { listRequests, requestReference, type DataClient } from "@alahillah/data";
import type { Locale } from "@alahillah/i18n";
import { Badge } from "@alahillah/ui/components/badge";
import { Button } from "@alahillah/ui/components/button";
import { cn } from "@alahillah/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "use-intl";
import { Link } from "../app/navigation";
import { REQUEST_FILTERS, type RequestFilterKey } from "../app/route";
import { FILTER_STATUSES, requestTypeOf } from "./model";
import { formatWhen } from "./time";
import { useNow } from "./use-now";

export const requestsKey = (userId: string, companyId: string) => [userId, companyId, "requests"];

export function RequestsList({
  client,
  userId,
  companyId,
  filter,
  locale,
}: {
  client: DataClient;
  userId: string;
  companyId: string;
  filter: RequestFilterKey;
  locale: Locale;
}) {
  const t = useTranslations("portal.requests");
  const common = useTranslations("common");
  const now = useNow();
  const requests = useQuery({
    queryKey: [...requestsKey(userId, companyId), filter],
    queryFn: () =>
      listRequests(client, companyId, { statuses: FILTER_STATUSES[filter], limit: 100 }),
  });

  return (
    <section aria-labelledby="requests-title" className="space-y-4">
      <h1 id="requests-title" className="text-xl font-semibold">
        {t("title")}
      </h1>
      <nav aria-label={t("filterLabel")}>
        <ul className="bg-muted grid grid-cols-3 gap-1 rounded-lg p-1">
          {REQUEST_FILTERS.map((key) => (
            <li key={key}>
              <Link
                to={{ name: "requests", filter: key }}
                aria-current={key === filter ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center justify-center rounded-md px-2 text-center text-sm",
                  "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
                  // Muted text on the muted track fails contrast: the selected tab is marked by its
                  // raised background and weight instead.
                  key === filter
                    ? "bg-background text-foreground font-semibold shadow-sm"
                    : "text-foreground hover:bg-background/60",
                )}
              >
                {t(`filters.${key}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {requests.isPending ? (
        <p role="status" className="text-muted-foreground">
          {common("loading")}
        </p>
      ) : requests.isError ? (
        <div role="alert" className="space-y-2">
          <p>{t("loadFailed")}</p>
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => void requests.refetch()}
          >
            {t("retry")}
          </Button>
        </div>
      ) : requests.data.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center">
          {t(`empty.${filter}`)}
        </p>
      ) : (
        <ul className="space-y-2">
          {requests.data.map((request) => {
            const when = formatWhen(new Date(request.created_at), now, locale);
            const reference = requestReference({
              type: requestTypeOf(request.type),
              number: request.number,
              isTest: request.is_test,
            });
            return (
              <li key={request.id}>
                <Link
                  to={{ name: "request", id: request.id }}
                  className="bg-card hover:bg-muted/50 focus-visible:ring-ring block rounded-lg border p-4 focus-visible:ring-2 focus-visible:outline-none"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <bdi dir="ltr" className="font-mono text-sm font-semibold">
                      {reference}
                    </bdi>
                    <Badge variant="secondary">{t(`type.${requestTypeOf(request.type)}`)}</Badge>
                    {request.is_test ? <Badge variant="outline">{t("test")}</Badge> : null}
                  </span>
                  <span className="mt-1 block text-base font-medium">
                    {request.customer_name ? <bdi>{request.customer_name}</bdi> : t("noName")}
                  </span>
                  <time
                    dateTime={request.created_at}
                    title={when.absolute}
                    className="text-muted-foreground mt-1 block text-sm"
                  >
                    {t("receivedAt", { when: when.relative })} · {when.absolute}
                  </time>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
