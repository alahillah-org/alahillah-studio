"use client";

// The catalog editors for one company (P1-08), shared by the studio (staff) and the portal
// (owners). Data only: no design or layout controls here (ADR-0006).
import type { DataClient } from "@alahillah/data";
import { Button } from "@alahillah/ui/components/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@alahillah/ui/components/tabs";
import { useTranslations } from "use-intl";
import { CategoryList } from "./category-list.tsx";
import { RecentlyRemoved } from "./recently-removed.tsx";
import { ServiceList } from "./service-list.tsx";
import { useCatalog } from "./use-catalog.ts";

export function CatalogEditor({ client, companyId }: { client: DataClient; companyId: string }) {
  const t = useTranslations("catalog");
  const { load, actions } = useCatalog(client, companyId);
  if (load.status === "loading") {
    return (
      <p role="status" className="text-muted-foreground">
        {t("loading")}
      </p>
    );
  }
  if (load.status === "error") {
    return (
      <div role="alert" className="space-y-2">
        <p>{t("loadFailed")}</p>
        <Button type="button" variant="outline" onClick={() => void actions.reload()}>
          {t("retry")}
        </Button>
      </div>
    );
  }
  const { data } = load;
  return (
    <Tabs defaultValue="services" className="space-y-4">
      <TabsList>
        <TabsTrigger value="services">{t("services")}</TabsTrigger>
        <TabsTrigger value="categories">{t("categories")}</TabsTrigger>
        <TabsTrigger value="removed">{t("recentlyRemoved")}</TabsTrigger>
      </TabsList>
      <TabsContent value="services">
        <ServiceList client={client} companyId={companyId} data={data} actions={actions} />
      </TabsContent>
      <TabsContent value="categories">
        <CategoryList data={data} actions={actions} />
      </TabsContent>
      <TabsContent value="removed">
        <RecentlyRemoved data={data} actions={actions} />
      </TabsContent>
    </Tabs>
  );
}
