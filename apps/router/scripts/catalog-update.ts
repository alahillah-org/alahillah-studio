// Bookkeeping for the catalog-update workflow (P0-05 spike; P1-11 owns the real workflow). It
// validates the workflow inputs and calls the Supabase functions that begin, finish or fail a
// build (supabase/migrations/*_p0_05_*.sql). Release tooling, like pointer.ts: runs in CI only,
// from the workflow's own commit, and is never imported by a site build (the secret key must not
// be reachable from apps/site-renderer; .claude/rules/database.md).
//
//   node catalog-update.ts validate --site <slug> --commit <sha> --reason <reason>
//   node catalog-update.ts begin    --site <slug> --commit <sha> --run-id <id> --out <catalog.json>
//   node catalog-update.ts finish   --site <slug> --commit <sha> --run-id <id> --release <id> \
//                                   --catalog <catalog.json> --timings <timings.json>
//   node catalog-update.ts fail     --site <slug> --run-id <id>
//
// Environment for begin, finish and fail: SUPABASE_URL and SUPABASE_SECRET_KEY (the CI key). The
// key travels only in the `apikey` header and is never printed. Each command prints one JSON line.
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { z } from "zod";
import { RELEASE, SLUG as SITE_SLUG } from "../src/route.ts";

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** A full commit SHA. Branch names and short SHAs are refused: the build must be exact. */
export const COMMIT_SHA = /^[0-9a-f]{40}$/;
/** Same pattern as the router's pointer check and the database. */
export const RELEASE_ID = RELEASE;
export const REASONS = ["catalog-change", "initial", "manual"] as const;
export type Reason = (typeof REASONS)[number];

export type Inputs = { site: string; commit: string; reason: Reason };

/** Validates the workflow's dispatch inputs. Throws with the first bad field, never echoing it. */
export function validateInputs(raw: {
  site?: string | undefined;
  commit?: string | undefined;
  reason?: string | undefined;
}): Inputs {
  const { site, commit, reason } = raw;
  if (site === undefined || !SITE_SLUG.test(site) || site.length > 63) {
    throw new Error("invalid input: site");
  }
  if (commit === undefined || !COMMIT_SHA.test(commit)) throw new Error("invalid input: commit");
  if (reason === undefined || !(REASONS as readonly string[]).includes(reason)) {
    throw new Error("invalid input: reason");
  }
  return { site, commit, reason: reason as Reason };
}

export function parseRunId(value: string | undefined): number {
  if (value === undefined || !/^[1-9][0-9]{0,17}$/.test(value)) throw new Error("invalid run id");
  const id = Number(value);
  if (!Number.isSafeInteger(id)) throw new Error("invalid run id");
  return id;
}

// Supabase -----------------------------------------------------------------------------------------

export type SupabaseTarget = { url: string; key: string; fetch: Fetch };

/** The hosted project, or the local stack for a manual check. */
const SUPABASE_URL = /^(https:\/\/[a-z0-9]{20}\.supabase\.co|http:\/\/127\.0\.0\.1:[0-9]{2,5})$/;

export function supabaseTarget(
  env: Record<string, string | undefined>,
  fetchFn: Fetch = fetch,
): SupabaseTarget {
  const url = env.SUPABASE_URL ?? "";
  const key = env.SUPABASE_SECRET_KEY ?? "";
  if (!SUPABASE_URL.test(url)) throw new Error("SUPABASE_URL must be https://<ref>.supabase.co");
  // Only a new-model secret key: never a publishable key or a legacy service_role JWT.
  if (!key.startsWith("sb_secret_"))
    throw new Error("SUPABASE_SECRET_KEY is missing or not a secret key");
  return { url, key, fetch: fetchFn };
}

/** Calls a database function through PostgREST with the secret key (role service_role). */
export async function rpc(target: SupabaseTarget, fn: string, args: object): Promise<unknown> {
  const res = await target.fetch(`${target.url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      // Secret keys are not JWTs: send them only as apikey (Supabase API keys guide).
      apikey: target.key,
      "Content-Type": "application/json",
      // Supabase refuses secret keys from browser-like User-Agents.
      "User-Agent": "alahillah-ci/catalog-update",
    },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  if (!res.ok) {
    // PostgREST errors carry the function's own message (e.g. "commit is not the live commit").
    let detail = `HTTP ${res.status}`;
    try {
      const body = JSON.parse(text) as { code?: unknown; message?: unknown };
      if (typeof body.code === "string") detail += ` ${body.code}`;
      if (typeof body.message === "string") detail += `: ${body.message.slice(0, 300)}`;
    } catch (_notJson) {
      detail += " (no JSON body)";
    }
    throw new Error(`${fn} failed: ${detail}`);
  }
  return text === "" ? null : (JSON.parse(text) as unknown);
}

// begin / finish / fail -------------------------------------------------------------------------

/** What catalog_update_begin returns; also the catalog file build-snapshot.ts reads. */
export const beginResultSchema = z.strictObject({
  siteId: z.guid(),
  slug: z.string().regex(SITE_SLUG),
  commitSha: z.string().regex(COMMIT_SHA),
  catalogVersion: z.number().int().nonnegative(),
  lastChangeAt: z.string().nullable(),
  queuedAt: z.string().nullable(),
  services: z.array(
    z.strictObject({
      id: z.guid(),
      name: z.strictObject({ en: z.string().exactOptional(), ar: z.string().exactOptional() }),
      sort: z.number().int(),
    }),
  ),
});
export type BeginResult = z.infer<typeof beginResultSchema>;

/**
 * The catalog file handed to the live commit's build-snapshot.ts. That script may be months older
 * than this tooling, so the file carries a format version and the reader ignores unknown fields.
 */
export const CATALOG_FORMAT = 1;
export const catalogFileSchema = beginResultSchema.extend({
  catalogFormat: z.literal(CATALOG_FORMAT),
});

export async function begin(
  target: SupabaseTarget,
  site: string,
  commit: string,
  runId: number,
): Promise<BeginResult> {
  const result = beginResultSchema.parse(
    await rpc(target, "catalog_update_begin", {
      p_slug: site,
      p_commit_sha: commit,
      p_run_id: runId,
    }),
  );
  if (result.slug !== site || result.commitSha !== commit) {
    throw new Error("catalog_update_begin returned another site or commit");
  }
  return result;
}

/**
 * Times the workflow measured (epoch ms), written to timings.json by the workflow. A served time
 * is null when waiting for the new release timed out: the switch happened, so the release is
 * still recorded, just without a latency.
 */
export const timingsSchema = z.strictObject({
  jobStartedAt: z.number().int().positive(),
  kvWrittenAt: z.number().int().positive(),
  servedSeconds: z.strictObject({
    en: z.number().nonnegative().nullable(),
    ar: z.number().nonnegative().nullable(),
  }),
});
export type Timings = z.infer<typeof timingsSchema>;

const seconds = (ms: number) => Math.round(ms / 100) / 10;

/**
 * Latency evidence for one run: from the owner's last saved change to the new release being
 * served at the runner's location (both locales), split into stages.
 */
export function computeMetrics(started: BeginResult, timings: Timings) {
  const { en, ar } = timings.servedSeconds;
  const switchSeconds = en === null || ar === null ? null : Math.max(en, ar);
  const servedAt = switchSeconds === null ? null : timings.kvWrittenAt + switchSeconds * 1000;
  const lastChange = started.lastChangeAt === null ? null : Date.parse(started.lastChangeAt);
  const queued = started.queuedAt === null ? null : Date.parse(started.queuedAt);
  return {
    lastChangeAt: started.lastChangeAt,
    queuedAt: started.queuedAt,
    jobStartedAt: new Date(timings.jobStartedAt).toISOString(),
    kvWrittenAt: new Date(timings.kvWrittenAt).toISOString(),
    servedAt: servedAt === null ? null : new Date(servedAt).toISOString(),
    latencySeconds:
      lastChange === null || servedAt === null ? null : seconds(servedAt - lastChange),
    stages: {
      // The debounce (2 minutes after the last edit) plus the wait for the next cron tick. Zero
      // when an edit landed between the claim and `begin` (it is in this build anyway).
      debounceAndCronSeconds:
        lastChange === null || queued === null ? null : seconds(Math.max(0, queued - lastChange)),
      // Dispatch, GitHub's queue and runner start.
      dispatchSeconds: queued === null ? null : seconds(timings.jobStartedAt - queued),
      // Checkout, install, build, upload.
      buildSeconds: seconds(timings.kvWrittenAt - timings.jobStartedAt),
      // KV write until both locales serve the new release at the runner's location.
      switchSeconds,
    },
  };
}

export async function finish(
  target: SupabaseTarget,
  args: {
    site: string;
    commit: string;
    runId: number;
    release: string;
    started: BeginResult;
    timings: Timings;
  },
): Promise<{ stillPending: boolean; metrics: ReturnType<typeof computeMetrics> }> {
  if (!RELEASE_ID.test(args.release)) throw new Error("invalid release id");
  const metrics = computeMetrics(args.started, args.timings);
  const result = z.strictObject({ stillPending: z.boolean() }).parse(
    await rpc(target, "catalog_update_finish", {
      p_slug: args.site,
      p_run_id: args.runId,
      p_release_id: args.release,
      p_commit_sha: args.commit,
      p_catalog_version: args.started.catalogVersion,
      p_metrics: metrics,
    }),
  );
  return { stillPending: result.stillPending, metrics };
}

export async function fail(target: SupabaseTarget, site: string, runId: number): Promise<boolean> {
  return z
    .boolean()
    .parse(await rpc(target, "catalog_update_fail", { p_slug: site, p_run_id: runId }));
}

// CLI ------------------------------------------------------------------------------------------------

async function main(argv: string[]): Promise<void> {
  const [command, ...rest] = argv;
  const { values } = parseArgs({
    args: rest,
    options: {
      site: { type: "string" },
      commit: { type: "string" },
      reason: { type: "string" },
      "run-id": { type: "string" },
      release: { type: "string" },
      out: { type: "string" },
      catalog: { type: "string" },
      timings: { type: "string" },
    },
    strict: true,
  });
  const print = (value: unknown) => console.log(JSON.stringify(value));

  switch (command) {
    case "validate": {
      print(validateInputs(values));
      return;
    }
    case "begin": {
      const { site, commit } = validateInputs({ ...values, reason: "manual" });
      if (!values.out) throw new Error("--out is required");
      const started = await begin(
        supabaseTarget(process.env),
        site,
        commit,
        parseRunId(values["run-id"]),
      );
      const file = { catalogFormat: CATALOG_FORMAT, ...started };
      writeFileSync(values.out, `${JSON.stringify(file, null, 2)}\n`);
      print({
        catalogVersion: started.catalogVersion,
        lastChangeAt: started.lastChangeAt,
        queuedAt: started.queuedAt,
        services: started.services.length,
      });
      return;
    }
    case "finish": {
      const { site, commit } = validateInputs({ ...values, reason: "manual" });
      if (!values.catalog || !values.timings || !values.release) {
        throw new Error("--catalog, --timings and --release are required");
      }
      const { catalogFormat: _format, ...started } = catalogFileSchema.parse(
        JSON.parse(readFileSync(values.catalog, "utf8")),
      );
      const timings = timingsSchema.parse(JSON.parse(readFileSync(values.timings, "utf8")));
      print(
        await finish(supabaseTarget(process.env), {
          site,
          commit,
          runId: parseRunId(values["run-id"]),
          release: values.release,
          started,
          timings,
        }),
      );
      return;
    }
    case "fail": {
      const site = values.site ?? "";
      if (!SITE_SLUG.test(site)) throw new Error("invalid input: site");
      print({
        marked: await fail(supabaseTarget(process.env), site, parseRunId(values["run-id"])),
      });
      return;
    }
    default:
      throw new Error("usage: catalog-update.ts validate|begin|finish|fail …");
  }
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
