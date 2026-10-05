// One cron tick of the owner change → website loop (plan §18.4, §20.5; P0-05).
//
// The database decides which sites are due (claim_due_catalog_updates: 2 minutes idle, no build
// in flight) and marks them queued in the same statement, so overlapping or repeated ticks never
// dispatch a site twice. For each claimed site this starts the catalog-update workflow and records
// its run. When the dispatch fails for a passing reason (5xx, 429, network) the claim is given back
// and the next tick tries again; when GitHub refuses it for good (bad credential, no such workflow
// or ref) the site is marked failed, so it is not retried every minute until the next edit.

import {
  createAppJwt,
  dispatchWorkflow,
  GitHubError,
  mintInstallationToken,
  type Fetch,
} from "./github";
import type { Rpc } from "@alahillah/data/server";
import type { CatalogUpdateConfig } from "./config";

/** The per-minute schedule (CRONS in scheduled.ts). `controller.cron` must match it exactly. */
export const CATALOG_UPDATE_CRON = "* * * * *";

/** Sites dispatched per tick; Workers Free allows 50 subrequests (2 per site plus 2 per tick). */
const CLAIM_LIMIT = 10;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COMMIT_SHA = /^[0-9a-f]{40}$/;

/**
 * GitHub answers that retrying cannot fix: 401 bad credential, 404 no access or no such
 * workflow, 422 bad ref or inputs. 403 is left out: GitHub also uses it for rate limits.
 */
const PERMANENT = new Set([401, 404, 422]);

export function isPermanent(error: unknown): boolean {
  return error instanceof GitHubError && PERMANENT.has(error.status);
}

export type ClaimedSite = { siteId: string; slug: string; commitSha: string };
export type DispatchInputs = { site: string; commit: string; reason: "catalog-change" };
export type Dispatcher = { dispatch(inputs: DispatchInputs): Promise<{ runId: number | null }> };
export type LogEntry = Record<string, string | number | boolean | null>;

export type TickSummary = {
  claimed: number;
  dispatched: number;
  released: number;
  failed: number;
  skipped: number;
};

/** Error text that is safe to log: our own errors carry status and code, never credentials. */
function describe(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`.slice(0, 300);
  return "unknown error";
}

function parseClaims(value: unknown): { valid: ClaimedSite[]; invalid: string[] } {
  const valid: ClaimedSite[] = [];
  const invalid: string[] = [];
  for (const row of Array.isArray(value) ? (value as Record<string, unknown>[]) : []) {
    const siteId = typeof row.site_id === "string" ? row.site_id : "unknown";
    const { slug, commit_sha: commitSha } = row;
    // The database already enforces these; a bad value must still never reach a workflow input.
    if (
      typeof slug === "string" &&
      SLUG.test(slug) &&
      typeof commitSha === "string" &&
      COMMIT_SHA.test(commitSha)
    ) {
      valid.push({ siteId, slug, commitSha });
    } else invalid.push(siteId);
  }
  return { valid, invalid };
}

export async function runCatalogUpdates(deps: {
  supabase: Rpc;
  dispatcher: Dispatcher;
  log: (entry: LogEntry) => void;
}): Promise<TickSummary> {
  const { supabase, dispatcher, log } = deps;
  const claims = parseClaims(
    await supabase.rpc("claim_due_catalog_updates", { p_limit: CLAIM_LIMIT }),
  );
  const summary: TickSummary = {
    claimed: claims.valid.length + claims.invalid.length,
    dispatched: 0,
    released: 0,
    failed: 0,
    skipped: claims.invalid.length,
  };
  // Left queued: the 20-minute stale rule makes it claimable again, and the log alerts a human.
  for (const siteId of claims.invalid) log({ event: "catalog_update_invalid_claim", siteId });

  for (const site of claims.valid) {
    let runId: number | null;
    try {
      ({ runId } = await dispatcher.dispatch({
        site: site.slug,
        commit: site.commitSha,
        reason: "catalog-change",
      }));
    } catch (error) {
      const permanent = isPermanent(error);
      log({
        event: "catalog_update_dispatch_failed",
        site: site.slug,
        permanent,
        error: describe(error),
      });
      try {
        if (permanent) {
          await supabase.rpc("fail_catalog_update_claim", { p_site_id: site.siteId });
          summary.failed++;
        } else {
          await supabase.rpc("release_catalog_update_claim", { p_site_id: site.siteId });
          summary.released++;
        }
      } catch (releaseError) {
        log({
          event: "catalog_update_release_failed",
          site: site.slug,
          error: describe(releaseError),
        });
      }
      continue;
    }
    summary.dispatched++;
    log({ event: "catalog_update_dispatched", site: site.slug, runId });
    // The run is already started: never give the claim back from here, or the site would be
    // dispatched twice. Without a recorded run id a failure before `begin` stays "queued" until
    // the stale rule (20 minutes) frees it.
    if (runId !== null) {
      try {
        await supabase.rpc("record_catalog_update_dispatch", {
          p_site_id: site.siteId,
          p_run_id: runId,
        });
      } catch (error) {
        log({ event: "catalog_update_record_failed", site: site.slug, error: describe(error) });
      }
    }
  }
  return summary;
}

/**
 * Dispatches as the GitHub App. The installation token is minted at most once per tick, and only
 * when a site is due (the RSA signature is the expensive part of a tick).
 */
export function createDispatcher(
  config: CatalogUpdateConfig,
  fetchFn: Fetch,
  nowSeconds: () => number,
): Dispatcher {
  let token: Promise<string> | undefined;
  const getToken = () =>
    (token ??= createAppJwt(config.appClientId, config.appPrivateKey, nowSeconds()).then((jwt) =>
      mintInstallationToken({
        fetch: fetchFn,
        jwt,
        installationId: config.appInstallationId,
        repository: config.repository,
      }),
    ));
  return {
    async dispatch(inputs) {
      return dispatchWorkflow({
        fetch: fetchFn,
        token: await getToken(),
        repository: config.repository,
        workflow: config.workflow,
        ref: config.ref,
        inputs,
      });
    },
  };
}
