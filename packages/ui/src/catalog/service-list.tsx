"use client";

// The company's services (P1-08): reorder with the keyboard, edit, remove (with undo), and a
// warning for items hidden on the Arabic site because their Arabic name is missing.
import type { DataClient } from "@alahillah/data";
import type { Locale } from "@alahillah/i18n";
import { Badge } from "@alahillah/ui/components/badge";
import { Button } from "@alahillah/ui/components/button";
import { useState } from "react";
import { toast } from "sonner";
import { useLocale, useTranslations } from "use-intl";
import { ItemNames } from "./item-names.tsx";
import { ReorderButtons } from "./reorder-buttons.tsx";
import { ServiceForm, type ServiceDraft } from "./service-form.tsx";
import {
  missingArabic,
  itemLabel,
  textOf,
  type CatalogActions,
  type CatalogState,
  type Service,
} from "./use-catalog.ts";

export function ServiceList({
  client,
  companyId,
  data,
  actions,
}: {
  client: DataClient;
  companyId: string;
  data: CatalogState;
  actions: CatalogActions;
}) {
  const t = useTranslations("catalog");
  const locale: Locale = useLocale().startsWith("ar") ? "ar" : "en";
  const [editing, setEditing] = useState<Service | "new" | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const total = data.services.length;

  const save = (draft: ServiceDraft) =>
    editing === "new" || editing === null
      ? actions.addService({ ...draft, sort: total + 1 })
      : actions.updateService(editing.id, draft);

  const photoOf = (service: Service | null) => {
    const photo = service?.photo_id ? (data.photos.get(service.photo_id) ?? null) : null;
    return { photo, preview: photo ? (data.previews.get(photo.storage_path) ?? null) : null };
  };

  return (
    <section aria-labelledby="services-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="services-heading" className="text-lg font-semibold">
          {t("services")}
        </h2>
        <Button type="button" onClick={() => setEditing("new")}>
          {t("addService")}
        </Button>
      </div>
      {editing ? (
        <ServiceForm
          key={editing === "new" ? "new" : editing.id}
          client={client}
          companyId={companyId}
          service={editing === "new" ? null : editing}
          categories={data.categories}
          removedCategories={data.removedCategories}
          {...photoOf(editing === "new" ? null : editing)}
          onSave={save}
          onCancel={() => {
            setEditing(null);
            // Photo changes (focal point, description, a new upload) are saved as they happen.
            void actions.reload();
          }}
          onError={(message) => toast.error(message)}
        />
      ) : null}
      {total === 0 ? <p className="text-muted-foreground">{t("emptyServices")}</p> : null}
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <ol className="space-y-2">
        {data.services.map((service, index) => {
          const { preview } = photoOf(service);
          const label = itemLabel(service.name, locale);
          return (
            <li
              key={service.id}
              data-service={textOf(service.name, "en") || textOf(service.name, "ar")}
              className="flex flex-wrap items-center gap-3 rounded-lg border p-3"
            >
              {preview ? (
                <img src={preview} alt="" className="size-14 shrink-0 rounded object-cover" />
              ) : (
                <span aria-hidden className="bg-muted size-14 shrink-0 rounded" />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <ItemNames name={service.name} />
                <div className="flex flex-wrap gap-1">
                  {missingArabic(service.name) ? (
                    <Badge
                      variant="destructive"
                      data-testid="missing-arabic"
                      // A sentence, not a tag: it wraps on phones instead of widening the page.
                      className="h-auto shrink rounded-lg text-start whitespace-normal"
                    >
                      {t("missingArabic")}
                    </Badge>
                  ) : null}
                  {service.featured ? <Badge variant="secondary">{t("featured")}</Badge> : null}
                  {service.visible ? null : <Badge variant="outline">{t("hidden")}</Badge>}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ReorderButtons
                  name={label}
                  position={index + 1}
                  total={total}
                  onMove={(by) => {
                    void actions.moveService(service.id, by);
                    setAnnouncement(t("moved", { name: label, position: index + 1 + by, total }));
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditing(service)}
                  aria-label={t("editItem", { name: label })}
                >
                  {t("edit")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => void actions.removeService(service)}
                  aria-label={t("removeItem", { name: label })}
                >
                  {t("remove")}
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
