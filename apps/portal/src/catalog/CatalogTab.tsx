// Services and Categories tabs: the shared catalog editors (P1-08), the same ones the studio uses.
// Data only, never design (ADR-0006). Every save already shows its own success, error and undo;
// here a change also asks the website status to look again, so "Changes saved" appears at once.
import type { DataClient } from "@alahillah/data";
import { Button } from "@alahillah/ui/components/button";
import { CategoryList, RecentlyRemoved, ServiceList, useCatalog } from "@alahillah/ui/catalog";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useTranslations } from "use-intl";
import { siteKey } from "../site/SiteStatusBanner";

export function CatalogTab({
  client,
  userId,
  companyId,
  tab,
}: {
  client: DataClient;
  userId: string;
  companyId: string;
  tab: "services" | "categories";
}) {
  const t = useTranslations("catalog");
  const nav = useTranslations("portal.nav");
  const queries = useQueryClient();
  const { load, actions } = useCatalog(client, companyId);

  // The catalog state is replaced after every load and every write: skip the first load.
  const loaded = useRef(false);
  const data = load.status === "ready" ? load.data : null;
  useEffect(() => {
    if (!data) return;
    if (loaded.current) void queries.invalidateQueries({ queryKey: siteKey(userId, companyId) });
    loaded.current = true;
  }, [data, queries, userId, companyId]);

  return (
    <section aria-labelledby="catalog-title" className="space-y-4">
      <h1 id="catalog-title" className="sr-only">
        {nav(tab)}
      </h1>
      {load.status === "loading" ? (
        <p role="status" className="text-muted-foreground">
          {t("loading")}
        </p>
      ) : load.status === "error" ? (
        <div role="alert" className="space-y-2">
          <p>{t("loadFailed")}</p>
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => void actions.reload()}
          >
            {t("retry")}
          </Button>
        </div>
      ) : tab === "services" ? (
        <>
          <ServiceList client={client} companyId={companyId} data={load.data} actions={actions} />
          <RecentlyRemoved data={load.data} actions={actions} />
        </>
      ) : (
        <CategoryList data={load.data} actions={actions} />
      )}
    </section>
  );
}
