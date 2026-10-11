"use client";

import type { Locale } from "@alahillah/i18n";
import { Badge } from "@alahillah/ui/components/badge";
import { Button } from "@alahillah/ui/components/button";
import { useState } from "react";
import { useLocale, useTranslations } from "use-intl";
import { CategoryForm } from "./category-form.tsx";
import { ItemNames } from "./item-names.tsx";
import { ReorderButtons } from "./reorder-buttons.tsx";
import {
  missingArabic,
  itemLabel,
  textOf,
  type CatalogActions,
  type CatalogState,
  type Category,
} from "./use-catalog.ts";

/** Service categories: optional groups for the services (P1-08). */
export function CategoryList({ data, actions }: { data: CatalogState; actions: CatalogActions }) {
  const t = useTranslations("catalog");
  const locale: Locale = useLocale().startsWith("ar") ? "ar" : "en";
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const total = data.categories.length;
  return (
    <section aria-labelledby="categories-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="categories-heading" className="text-lg font-semibold">
          {t("categories")}
        </h2>
        <Button type="button" onClick={() => setEditing("new")}>
          {t("addCategory")}
        </Button>
      </div>
      {editing ? (
        <CategoryForm
          key={editing === "new" ? "new" : editing.id}
          category={editing === "new" ? null : editing}
          onSave={(name) =>
            editing === "new" ? actions.addCategory(name) : actions.updateCategory(editing.id, name)
          }
          onCancel={() => setEditing(null)}
        />
      ) : null}
      {total === 0 ? <p className="text-muted-foreground">{t("emptyCategories")}</p> : null}
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <ol className="space-y-2">
        {data.categories.map((category, index) => {
          const label = itemLabel(category.name, locale);
          return (
            <li
              key={category.id}
              data-category={textOf(category.name, "en") || textOf(category.name, "ar")}
              className="flex flex-wrap items-center gap-3 rounded-lg border p-3"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <ItemNames name={category.name} />
                {missingArabic(category.name) ? (
                  <Badge
                    variant="destructive"
                    data-testid="missing-arabic"
                    // A sentence, not a tag: it wraps on phones instead of widening the page.
                    className="h-auto shrink rounded-lg text-start whitespace-normal"
                  >
                    {t("missingArabic")}
                  </Badge>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ReorderButtons
                  name={label}
                  position={index + 1}
                  total={total}
                  onMove={(by) => {
                    void actions.moveCategory(category.id, by);
                    setAnnouncement(t("moved", { name: label, position: index + 1 + by, total }));
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditing(category)}
                  aria-label={t("editItem", { name: label })}
                >
                  {t("edit")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => void actions.removeCategory(category)}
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
