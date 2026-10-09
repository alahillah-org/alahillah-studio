"use client";

import { formatDate, type Locale } from "@alahillah/i18n";
import { Button } from "@alahillah/ui/components/button";
import { useLocale, useTranslations } from "use-intl";
import { ItemNames } from "./item-names.tsx";
import { itemLabel, type CatalogActions, type CatalogState } from "./use-catalog.ts";

/** Removed services and categories, restorable until the purge deletes them after 30 days. */
export function RecentlyRemoved({
  data,
  actions,
}: {
  data: CatalogState;
  actions: CatalogActions;
}) {
  const t = useTranslations("catalog");
  const locale: Locale = useLocale().startsWith("ar") ? "ar" : "en";
  const rows = [
    ...data.removedServices.map((item) => ({
      id: item.id,
      name: item.name,
      deletedAt: item.deleted_at,
      restore: () => actions.restoreService(item),
    })),
    ...data.removedCategories.map((item) => ({
      id: item.id,
      name: item.name,
      deletedAt: item.deleted_at,
      restore: () => actions.restoreCategory(item),
    })),
  ];
  return (
    <section aria-labelledby="removed-heading" className="space-y-3">
      <h2 id="removed-heading" className="text-lg font-semibold">
        {t("recentlyRemoved")}
      </h2>
      <p className="text-muted-foreground text-sm">{t("recentlyRemovedHelp")}</p>
      {rows.length === 0 ? <p className="text-muted-foreground">{t("noneRemoved")}</p> : null}
      <ul className="space-y-2">
        {rows.map((row) => {
          const label = itemLabel(row.name, locale);
          return (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
            >
              <div className="min-w-0 space-y-1">
                <ItemNames name={row.name} />
                <p className="text-muted-foreground text-sm">
                  {row.deletedAt
                    ? t("removedAt", { date: formatDate(new Date(row.deletedAt), locale) })
                    : null}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => void row.restore()}
                aria-label={t("restoreItem", { name: label })}
              >
                {t("restore")}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
