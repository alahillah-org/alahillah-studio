// Services and service categories (plan §16, §20.2). Every call runs as the caller's session:
// row-level security limits owners to their own company, agency staff need aal2. Removal is soft
// (the server stamps deleted_at; the purge deletes after 30 days); hard delete is staff-only and
// not offered here.
import type { z } from "zod";
import type { DataClient } from "../client.ts";
import {
  reorderIds,
  serviceCategoryCreate,
  serviceCategoryUpdate,
  serviceCreate,
  serviceUpdate,
} from "../schemas.ts";
import { many, one, value } from "./result.ts";

export const SERVICE_COLUMNS =
  "id, company_id, category_id, name, short_desc, body, photo_id, price_label, featured, visible, sort, deleted_at, created_at, updated_at" as const;
export const SERVICE_CATEGORY_COLUMNS =
  "id, company_id, name, sort, deleted_at, created_at, updated_at" as const;

/** Which rows to list: the live catalog (default) or the "recently removed" view. */
export type ListOptions = { removed?: boolean };

// Services ------------------------------------------------------------------------------------------

export async function listServices(
  client: DataClient,
  companyId: string,
  options: ListOptions = {},
) {
  const query = client.from("services").select(SERVICE_COLUMNS).eq("company_id", companyId);
  const filtered = options.removed
    ? query.not("deleted_at", "is", null)
    : query.is("deleted_at", null);
  return many("listServices", await filtered.order("sort").order("id"));
}

export async function createService(client: DataClient, input: z.input<typeof serviceCreate>) {
  const row = serviceCreate.parse(input);
  return one("createService", await client.from("services").insert(row).select(SERVICE_COLUMNS));
}

export async function updateService(
  client: DataClient,
  id: string,
  patch: z.input<typeof serviceUpdate>,
) {
  const changes = serviceUpdate.parse(patch);
  return one(
    "updateService",
    await client.from("services").update(changes).eq("id", id).select(SERVICE_COLUMNS),
  );
}

/** Soft delete. The database stamps the time; the item can be restored for 30 days. */
export async function removeService(client: DataClient, id: string) {
  return one(
    "removeService",
    await client
      .from("services")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id)
      .select(SERVICE_COLUMNS),
  );
}

export async function restoreService(client: DataClient, id: string) {
  return one(
    "restoreService",
    await client.from("services").update({ deleted_at: null }).eq("id", id).select(SERVICE_COLUMNS),
  );
}

/** Sets sort 1..n in list order, in one statement (one activity entry). */
export async function reorderServices(
  client: DataClient,
  companyId: string,
  ids: readonly string[],
) {
  const list = reorderIds.parse(ids);
  return value(
    "reorderServices",
    await client.rpc("reorder_services", { p_company_id: companyId, p_ids: list }),
  );
}

// Categories ------------------------------------------------------------------------------------------

export async function listServiceCategories(
  client: DataClient,
  companyId: string,
  options: ListOptions = {},
) {
  const query = client
    .from("service_categories")
    .select(SERVICE_CATEGORY_COLUMNS)
    .eq("company_id", companyId);
  const filtered = options.removed
    ? query.not("deleted_at", "is", null)
    : query.is("deleted_at", null);
  return many("listServiceCategories", await filtered.order("sort").order("id"));
}

export async function createServiceCategory(
  client: DataClient,
  input: z.input<typeof serviceCategoryCreate>,
) {
  const row = serviceCategoryCreate.parse(input);
  return one(
    "createServiceCategory",
    await client.from("service_categories").insert(row).select(SERVICE_CATEGORY_COLUMNS),
  );
}

export async function updateServiceCategory(
  client: DataClient,
  id: string,
  patch: z.input<typeof serviceCategoryUpdate>,
) {
  const changes = serviceCategoryUpdate.parse(patch);
  return one(
    "updateServiceCategory",
    await client
      .from("service_categories")
      .update(changes)
      .eq("id", id)
      .select(SERVICE_CATEGORY_COLUMNS),
  );
}

export async function removeServiceCategory(client: DataClient, id: string) {
  return one(
    "removeServiceCategory",
    await client
      .from("service_categories")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id)
      .select(SERVICE_CATEGORY_COLUMNS),
  );
}

export async function restoreServiceCategory(client: DataClient, id: string) {
  return one(
    "restoreServiceCategory",
    await client
      .from("service_categories")
      .update({ deleted_at: null })
      .eq("id", id)
      .select(SERVICE_CATEGORY_COLUMNS),
  );
}

export async function reorderServiceCategories(
  client: DataClient,
  companyId: string,
  ids: readonly string[],
) {
  const list = reorderIds.parse(ids);
  return value(
    "reorderServiceCategories",
    await client.rpc("reorder_service_categories", { p_company_id: companyId, p_ids: list }),
  );
}
