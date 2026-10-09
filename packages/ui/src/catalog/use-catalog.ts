"use client";

// The catalog of one company, for the editors (P1-08). Works with any signed-in session: agency
// staff (aal2) or the company's owner. Row-level security decides; this only reflects it. Changes
// show at once and are rolled back, with an error toast, when the database refuses them.
import {
  createService,
  createServiceCategory,
  DataError,
  getPhotos,
  listServiceCategories,
  listServices,
  NotFoundError,
  photoPreviewUrls,
  removeService,
  removeServiceCategory,
  reorderServiceCategories,
  reorderServices,
  restoreService,
  restoreServiceCategory,
  updateService,
  updateServiceCategory,
  type DataClient,
} from "@alahillah/data";
import { useLocale, useTranslations } from "use-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

export type Service = Awaited<ReturnType<typeof listServices>>[number];
export type Category = Awaited<ReturnType<typeof listServiceCategories>>[number];
export type Photo = Awaited<ReturnType<typeof getPhotos>>[number];
export type Localized = { en?: string; ar?: string };

export type CatalogState = {
  services: Service[];
  categories: Category[];
  removedServices: Service[];
  removedCategories: Category[];
  photos: Map<string, Photo>;
  previews: Map<string, string>;
};

export type CatalogLoad =
  { status: "loading" } | { status: "error" } | { status: "ready"; data: CatalogState };

/** Plain text of a localized jsonb column for one language ("" when missing). */
export function textOf(value: unknown, locale: "en" | "ar"): string {
  if (value && typeof value === "object" && locale in value) {
    const text = (value as Record<string, unknown>)[locale];
    return typeof text === "string" ? text : "";
  }
  return "";
}

/**
 * What the editors call an item (button names, announcements): its name in the interface's
 * language, else the other one, because in the editor it is the only way to tell items apart.
 * Sites never do this: a missing Arabic name hides the item there (ADR-0007).
 */
export function itemLabel(name: unknown, locale: "en" | "ar"): string {
  return textOf(name, locale) || textOf(name, locale === "ar" ? "en" : "ar");
}

/**
 * The message key for a refused or failed write. Database and storage wording never reaches the
 * screen (it is English and names internals: security review P1-08); callers log the detail.
 */
export function failureKey(error: unknown): "notAllowed" | "genericError" {
  if (error instanceof NotFoundError) return "notAllowed";
  if (!(error instanceof DataError)) return "genericError";
  // Postgres refuses with 42501; Storage with HTTP 403, or 400 naming row-level security.
  const refused =
    error.code === "42501" ||
    error.code === "403" ||
    (error.code === "400" && /row-level security/i.test(error.message));
  return refused ? "notAllowed" : "genericError";
}

/** The item is hidden on the Arabic site until it has an Arabic name (plan §16, ADR-0007). */
export function missingArabic(name: unknown): boolean {
  return textOf(name, "ar").trim() === "";
}

/** A list in a new order with one item moved by `by` places (reorder logic, unit-tested). */
export function moved<T extends { id: string }>(list: readonly T[], id: string, by: -1 | 1): T[] {
  const index = list.findIndex((item) => item.id === id);
  const target = index + by;
  if (index < 0 || target < 0 || target >= list.length) return [...list];
  const next = [...list];
  [next[index], next[target]] = [next[target] as T, next[index] as T];
  return next;
}

async function loadAll(client: DataClient, companyId: string): Promise<CatalogState> {
  const [services, categories, removedServices, removedCategories] = await Promise.all([
    listServices(client, companyId),
    listServiceCategories(client, companyId),
    listServices(client, companyId, { removed: true }),
    listServiceCategories(client, companyId, { removed: true }),
  ]);
  const photoIds = [
    ...new Set([...services, ...removedServices].flatMap((s) => (s.photo_id ? [s.photo_id] : []))),
  ];
  const photos = await getPhotos(client, photoIds);
  const previews = await photoPreviewUrls(
    client,
    photos.map((photo) => photo.storage_path),
  );
  return {
    services,
    categories,
    removedServices,
    removedCategories,
    photos: new Map(photos.map((photo) => [photo.id, photo])),
    previews,
  };
}

export function useCatalog(client: DataClient, companyId: string) {
  const t = useTranslations("catalog");
  const [load, setLoad] = useState<CatalogLoad>({ status: "loading" });
  // The latest list for reorders: two quick moves must not start from the same old order. A move
  // updates it at once; loads replace it.
  const latest = useRef<CatalogState | null>(null);
  useEffect(() => {
    latest.current = load.status === "ready" ? load.data : null;
  }, [load]);
  // Reorder writes run one after another, so a later order never lands before an earlier one.
  const reorders = useRef<Promise<unknown>>(Promise.resolve());
  const queued = useCallback((write: () => Promise<unknown>) => {
    const run = reorders.current.then(write);
    reorders.current = run.catch(() => undefined);
    return run;
  }, []);
  const locale: "en" | "ar" = useLocale().startsWith("ar") ? "ar" : "en";

  const reload = useCallback(async () => {
    try {
      setLoad({ status: "ready", data: await loadAll(client, companyId) });
    } catch (error) {
      console.error("catalog: load failed", error);
      setLoad({ status: "error" });
    }
  }, [client, companyId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const reason = useCallback((error: unknown) => t(failureKey(error)), [t]);

  /**
   * Shows `optimistic` at once, runs `write`, then reloads (the database decides the final state).
   * On failure the previous state comes back and the reason is shown.
   */
  const change = useCallback(
    async (optimistic: (data: CatalogState) => CatalogState, write: () => Promise<unknown>) => {
      let previous: CatalogState | null = null;
      setLoad((current) => {
        if (current.status !== "ready") return current;
        previous = current.data;
        return { status: "ready", data: optimistic(current.data) };
      });
      try {
        await write();
        await reload();
        return true;
      } catch (error) {
        console.error("catalog: write failed", error);
        if (previous) {
          const restore = previous;
          setLoad({ status: "ready", data: restore });
        }
        toast.error(t("saveFailed", { reason: reason(error) }));
        return false;
      }
    },
    [reload, reason, t],
  );

  const actions = {
    reload,
    reason,
    addService: (input: Omit<Parameters<typeof createService>[1], "company_id">) =>
      change(
        (data) => data,
        () => createService(client, { ...input, company_id: companyId }),
      ),
    updateService: (id: string, patch: Parameters<typeof updateService>[2]) =>
      change(
        (data) => ({
          ...data,
          services: data.services.map((s) => (s.id === id ? ({ ...s, ...patch } as Service) : s)),
        }),
        () => updateService(client, id, patch),
      ),
    removeService: async (service: Service) => {
      const ok = await change(
        (data) => ({ ...data, services: data.services.filter((s) => s.id !== service.id) }),
        () => removeService(client, service.id),
      );
      if (ok) {
        const name = itemLabel(service.name, locale);
        toast(t("removedToast", { name }), {
          duration: 8000,
          action: { label: t("undo"), onClick: () => void actions.restoreService(service) },
        });
      }
    },
    restoreService: (service: Service) =>
      change(
        (data) => ({
          ...data,
          removedServices: data.removedServices.filter((s) => s.id !== service.id),
        }),
        () => restoreService(client, service.id),
      ),
    moveService: (id: string, by: -1 | 1) => {
      const current = latest.current;
      if (!current) return Promise.resolve(false);
      const services = moved(current.services, id, by);
      latest.current = { ...current, services };
      return change(
        (data) => ({ ...data, services }),
        () =>
          queued(() =>
            reorderServices(
              client,
              companyId,
              services.map((s) => s.id),
            ),
          ),
      );
    },
    addCategory: (name: Localized) =>
      change(
        (data) => data,
        () => createServiceCategory(client, { company_id: companyId, name }),
      ),
    updateCategory: (id: string, name: Localized) =>
      change(
        (data) => ({
          ...data,
          categories: data.categories.map((c) => (c.id === id ? ({ ...c, name } as Category) : c)),
        }),
        () => updateServiceCategory(client, id, { name }),
      ),
    removeCategory: async (category: Category) => {
      const ok = await change(
        (data) => ({ ...data, categories: data.categories.filter((c) => c.id !== category.id) }),
        () => removeServiceCategory(client, category.id),
      );
      if (ok) {
        const name = itemLabel(category.name, locale);
        toast(t("removedToast", { name }), {
          duration: 8000,
          action: { label: t("undo"), onClick: () => void actions.restoreCategory(category) },
        });
      }
    },
    restoreCategory: (category: Category) =>
      change(
        (data) => ({
          ...data,
          removedCategories: data.removedCategories.filter((c) => c.id !== category.id),
        }),
        () => restoreServiceCategory(client, category.id),
      ),
    moveCategory: (id: string, by: -1 | 1) => {
      const current = latest.current;
      if (!current) return Promise.resolve(false);
      const categories = moved(current.categories, id, by);
      latest.current = { ...current, categories };
      return change(
        (data) => ({ ...data, categories }),
        () =>
          queued(() =>
            reorderServiceCategories(
              client,
              companyId,
              categories.map((c) => c.id),
            ),
          ),
      );
    },
  };

  return { load, actions };
}

export type CatalogActions = ReturnType<typeof useCatalog>["actions"];
