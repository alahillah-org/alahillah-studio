// The website status from the `sites` row (portal rules; ADR-0006): "Updating your website…",
// "Website updated at …" or "Update failed; our team has been notified". Owners can read these
// columns only (column grants, P1-04); the releases table stays private.
import type { Tables } from "@alahillah/data";

export const SITE_COLUMNS =
  "id, live_release_id, changes_pending_since, catalog_version, build_catalog_version, last_build_status, last_build_status_at" as const;

export type SiteRow = Pick<
  Tables<"sites">,
  | "id"
  | "live_release_id"
  | "changes_pending_since"
  | "catalog_version"
  | "build_catalog_version"
  | "last_build_status"
  | "last_build_status_at"
>;

export type SiteStatus =
  | { kind: "updated"; at: Date }
  | { kind: "pending" }
  | { kind: "updating" }
  | { kind: "failed"; retryPending: boolean }
  | { kind: "unpublished" }
  | { kind: "none" };

export function siteStatus(site: SiteRow | null): SiteStatus {
  if (!site) return { kind: "none" };
  switch (site.last_build_status) {
    case "queued":
    case "building":
      return { kind: "updating" };
    case "failed":
      // A change newer than the failed build is retried by the cron after the debounce. Failures
      // alert our team (api Worker build alerts, P1-05), so the owner is told we know.
      return {
        kind: "failed",
        retryPending: site.catalog_version > (site.build_catalog_version ?? -1),
      };
  }
  if (site.changes_pending_since !== null) return { kind: "pending" };
  if (site.live_release_id === null) return { kind: "unpublished" };
  return { kind: "updated", at: new Date(site.last_build_status_at) };
}

/** Poll quickly while something is about to change, slowly otherwise (and never offline). */
export function pollInterval(status: SiteStatus): number {
  return status.kind === "pending" || status.kind === "updating" ? 5_000 : 60_000;
}
