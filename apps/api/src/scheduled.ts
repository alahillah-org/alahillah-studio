// The scheduled jobs (plan §20.5). Three cron triggers, so each job has its own CPU and subrequest
// budget (Workers Free: 10 ms and 50 per invocation) and a late or skipped tick never takes another
// job with it. Every job is idempotent: Cloudflare doesn't document overlap or retries.
//
//   * * * * *    catalog updates: dispatch rebuilds for idle pending sites (P0-05, ADR-0013)
//   */5 * * * *  notification outbox: send what is due, retry what failed (P1-13)
//   0 23 * * *   daily at 03:00 in Dubai: purge removed catalog items and their photo files, purge
//                test submissions older than 7 days, report sites whose builds keep failing
import type { Fetch, Rpc, Storage } from "@alahillah/data/server";
import { CATALOG_UPDATE_CRON, createDispatcher, runCatalogUpdates } from "./catalog-updates";
import { catalogUpdatesDisabled, readConfig } from "./config";
import type { Bindings } from "./env";
import { errorName, type Logger } from "./log";
import { dispatchNotifications, type NotificationsResult } from "./notify";
import { OUTBOX_BATCH } from "./outbox";

export const CRONS = {
  catalogUpdates: CATALOG_UPDATE_CRON,
  outbox: "*/5 * * * *",
  daily: "0 23 * * *",
} as const;

/** A site is reported once its builds have failed this many times in a row (decision 2026-10-05). */
export const ALERT_AFTER_FAILURES = 3;

export type ScheduledDeps = {
  env: Bindings;
  /** Database functions with the secret key, or null when the settings are not valid. */
  rpc: Rpc | null;
  storage: Storage | null;
  /** Names of the settings that are missing or invalid (logged when rpc is null). */
  configProblems: string[];
  /** The email notification services, or why there are none (notify.ts). */
  notifications: NotificationsResult;
  fetch: Fetch;
  now: () => number;
  log: Logger;
};

export async function runScheduled(cron: string, deps: ScheduledDeps): Promise<void> {
  try {
    switch (cron) {
      case CRONS.catalogUpdates:
        return await catalogUpdates(deps);
      case CRONS.outbox:
        return await outbox(deps);
      case CRONS.daily:
        return await daily(deps);
      default:
        // A schedule in wrangler.jsonc this code doesn't know (or `wrangler dev` without ?cron=).
        deps.log("scheduled_unknown_cron", { cron }, "warn");
    }
  } catch (error) {
    // The invocation log is off: without this line a failing job (the database down, a missing
    // function) would leave no trace. Class name only: messages can quote data.
    deps.log("scheduled_failed", { cron, error: errorName(error) }, "error");
  }
}

async function catalogUpdates(deps: ScheduledDeps): Promise<void> {
  const { env, log } = deps;
  // Off on purpose (empty App ids): silent here, reported once a day by the daily job.
  if (catalogUpdatesDisabled(env)) return;
  const result = readConfig(env);
  if (!result.ok || deps.rpc === null) {
    // Names only, never values.
    const problems = result.ok ? deps.configProblems.join(",") : result.problems.join(",");
    log("catalog_update_not_configured", { problems }, "error");
    return;
  }
  const summary = await runCatalogUpdates({
    supabase: deps.rpc,
    dispatcher: createDispatcher(result.config, deps.fetch, () => Math.floor(deps.now() / 1000)),
    log: ({ event, ...fields }) =>
      log(String(event), fields, event === "catalog_update_dispatched" ? "info" : "error"),
  });
  if (summary.claimed > 0) log("catalog_update_tick", summary);
}

async function outbox(deps: ScheduledDeps): Promise<void> {
  const { notifications, log } = deps;
  // Off on purpose (no Resend key): silent here, reported once a day by the daily job.
  if (notifications.status === "disabled") return;
  if (notifications.status === "invalid") {
    // Names only, never values. Rows wait as pending until it is fixed.
    log("email_not_configured", { problems: notifications.problems.join(",") }, "error");
    return;
  }
  const summary = await dispatchNotifications(notifications.services, OUTBOX_BATCH, deps.now, log);
  if (summary.claimed > 0) log("outbox_tick", summary);
}

type PurgeResult = {
  services?: unknown;
  serviceCategories?: unknown;
  photos?: unknown;
  photoPaths?: unknown;
};

const count = (value: unknown): number => (typeof value === "number" ? value : 0);

async function daily(deps: ScheduledDeps): Promise<void> {
  const { rpc, storage, log } = deps;
  if (catalogUpdatesDisabled(deps.env)) log("catalog_updates_disabled", {}, "warn");
  if (deps.notifications.status === "disabled") log("email_disabled", {}, "warn");
  if (rpc === null || storage === null) {
    log("daily_not_configured", { problems: deps.configProblems.join(",") }, "error");
    return;
  }

  // Each step on its own: one failing never stops the others, and tomorrow retries it.
  const step = async (name: string, work: () => Promise<void>) => {
    try {
      await work();
    } catch (error) {
      log("daily_step_failed", { step: name, error: errorName(error) }, "error");
    }
  };

  await step("catalog_purge", async () => {
    const purged = ((await rpc.rpc("purge_deleted_catalog_items", {})) ?? {}) as PurgeResult;
    const paths = Array.isArray(purged.photoPaths)
      ? purged.photoPaths.filter((path): path is string => typeof path === "string")
      : [];
    let deleted = 0;
    let confirmed = 0;
    if (paths.length > 0) {
      // Storage refuses SQL deletes: the files go through its API, then the database drops each
      // key whose file is really gone. A failure keeps the keys queued for tomorrow.
      deleted = (await storage.remove("photos", paths)).length;
      confirmed = count(await rpc.rpc("confirm_photo_files_deleted", { p_paths: paths }));
    }
    log("daily_catalog_purge", {
      services: count(purged.services),
      categories: count(purged.serviceCategories),
      photos: count(purged.photos),
      filesQueued: paths.length,
      filesDeleted: deleted,
      filesConfirmed: confirmed,
    });
  });

  await step("test_request_purge", async () => {
    log("daily_test_request_purge", { requests: count(await rpc.rpc("purge_test_requests", {})) });
  });

  await step("build_alerts", async () => {
    const rows = await rpc.rpc("catalog_update_alerts", { p_min_failures: ALERT_AFTER_FAILURES });
    for (const row of Array.isArray(rows) ? (rows as Record<string, unknown>[]) : []) {
      log(
        "alert_catalog_update",
        {
          site: typeof row.slug === "string" ? row.slug : "unknown",
          reason: typeof row.reason === "string" ? row.reason : "unknown",
          count: count(row.count),
        },
        "error",
      );
    }
  });
}
