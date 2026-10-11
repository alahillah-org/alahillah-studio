// The release workflows' database calls (P1-11; grew from the P0-05 catalog-update spike). Every
// call is a function in supabase/migrations/*_p1_11_releases.sql (or P0-05's catalog-update ones),
// made with the CI secret key. Release tooling: runs in CI only, from the workflow's own commit,
// and is never imported by a site build (the secret key must not be reachable from
// apps/site-renderer; .claude/rules/database.md).
//
//   node supabase.ts validate --site <slug> --commit <sha> --reason <reason>
//   node supabase.ts read     --site <slug> --out <catalog.json> [--expect-company <uuid>|null]
//   node supabase.ts begin    --site <slug> --commit <sha> --run-id <id> --out <catalog.json>
//   node supabase.ts finish   --site <slug> --commit <sha> --run-id <id> --release <id> \
//                             --catalog <catalog.json> --timings <timings.json>
//   node supabase.ts fail     --site <slug> --run-id <id>
//   node supabase.ts record   --site <slug> --release <id> --kind demo|production --commit <sha> \
//                             --run-id <id> --catalog <catalog.json> --snapshot <snapshot.json> \
//                             [--site-settings <settings.json>]   (production; note from APPROVAL_NOTE)
//   node supabase.ts conflicts --site <slug> --plan <plan.json>   (fails if another site owns a host)
//   node supabase.ts history  --site <slug>
//   node supabase.ts rollback-target --site <slug> [--release <id>]   (default: the one before live)
//   node supabase.ts rollback --site <slug> --release <id> --run-id <id>   (note from ROLLBACK_NOTE)
//   node supabase.ts failure  --site <slug> --kind demo|publish|rollback --run-id <id> [--release <id>]
//
// Environment: SUPABASE_URL and SUPABASE_SECRET_KEY (the CI key), GITHUB_ACTOR. The key travels
// only in the `apikey` header and is never printed. Notes come from environment variables so a
// typed approval note never passes through a shell command line. With --dry-run nothing is sent:
// the call that would be made is printed instead. Each command prints one JSON line.
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { parseSnapshot } from "@alahillah/engine";
import { RELEASE, SLUG as SITE_SLUG } from "@alahillah/router/route";
import { z } from "zod";

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** A full commit SHA. Branch names and short SHAs are refused: the build must be exact. */
export const COMMIT_SHA = /^[0-9a-f]{40}$/;
/** Same pattern as the router's pointer check and the database. */
export const RELEASE_ID = RELEASE;
export const REASONS = ["catalog-change", "initial", "manual"] as const;
export type Reason = (typeof REASONS)[number];
/** A GitHub login, or an App's bot user (`<app>[bot]`), as the database checks it. */
export const ACTOR = /^[A-Za-z0-9](-?[A-Za-z0-9]){0,38}(\[bot\])?$/;
const MAX_NOTE = 1000;

export type Inputs = { site: string; commit: string; reason: Reason };

/** Validates the workflow's dispatch inputs. Throws with the first bad field, never echoing it. */
export function validateInputs(raw: {
  site?: string | undefined;
  commit?: string | undefined;
  reason?: string | undefined;
}): Inputs {
  const { site, commit, reason } = raw;
  const validSite = validateSite(site);
  if (commit === undefined || !COMMIT_SHA.test(commit)) throw new Error("invalid input: commit");
  if (reason === undefined || !(REASONS as readonly string[]).includes(reason)) {
    throw new Error("invalid input: reason");
  }
  return { site: validSite, commit, reason: reason as Reason };
}

export function validateSite(site: string | undefined): string {
  if (site === undefined || !SITE_SLUG.test(site) || site.length > 63) {
    throw new Error("invalid input: site");
  }
  return site;
}

export function validateRelease(release: string | undefined): string {
  if (release === undefined || !RELEASE_ID.test(release)) throw new Error("invalid release id");
  return release;
}

export function validateActor(actor: string | undefined): string {
  if (actor === undefined || !ACTOR.test(actor)) throw new Error("invalid actor");
  return actor;
}

/** A note typed by a person: trimmed, at most 1000 characters, no control characters but newlines. */
export function validateNote(note: string | undefined, required: boolean): string | null {
  const trimmed = (note ?? "").trim();
  if (trimmed === "") {
    if (required) throw new Error("a note is required");
    return null;
  }
  if (trimmed.length > MAX_NOTE) throw new Error(`the note is longer than ${MAX_NOTE} characters`);
  // eslint-disable-next-line no-control-regex -- the point is to refuse control characters
  if (/[\u0000-\u0009\u000b-\u001f\u007f]/.test(trimmed)) {
    throw new Error("the note contains control characters");
  }
  return trimmed;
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

/**
 * A target that sends nothing (--dry-run): it records each call and answers with the canned
 * response for that function, so a whole workflow can be rehearsed without a database.
 */
export function dryRunTarget(answers: Record<string, unknown>, log: (line: string) => void) {
  const fetchFn: Fetch = async (input, init) => {
    const fn = input.split("/rpc/")[1] ?? input;
    log(JSON.stringify({ dryRun: true, rpc: fn, args: JSON.parse(String(init?.body ?? "{}")) }));
    return new Response(JSON.stringify(answers[fn] ?? null), { status: 200 });
  };
  return { url: "http://127.0.0.1:54321", key: "sb_secret_dry_run", fetch: fetchFn };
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
      "User-Agent": "alahillah-ci/release",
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

// The catalog file ---------------------------------------------------------------------------------

const localized = z.record(z.string(), z.string());

/** One service as private.release_catalog() returns it (catalog format 1, since P1-11 in full). */
export const catalogServiceSchema = z.strictObject({
  id: z.guid(),
  name: localized,
  description: localized.exactOptional(),
  priceLabel: localized.exactOptional(),
  photo: z
    .strictObject({
      id: z.guid(),
      alt: localized.nullable(),
      focal: z.strictObject({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }),
    })
    .exactOptional(),
  category: z.null(),
  featured: z.boolean(),
  sort: z.number().int(),
});

/** A company photo: where its original is stored, so the release downloads the ones it shows. */
export const catalogPhotoSchema = z.strictObject({
  id: z.guid(),
  storagePath: z
    .string()
    .regex(
      /^companies\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpe?g|png|webp|avif)$/,
      "a photo path under companies/<company>/",
    ),
  sha256: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .nullable(),
});
export type CatalogPhoto = z.infer<typeof catalogPhotoSchema>;

/** What catalog_update_begin returns. */
export const beginResultSchema = z.strictObject({
  siteId: z.guid(),
  slug: z.string().regex(SITE_SLUG),
  commitSha: z.string().regex(COMMIT_SHA),
  catalogVersion: z.number().int().nonnegative(),
  lastChangeAt: z.string().nullable(),
  queuedAt: z.string().nullable(),
  services: z.array(catalogServiceSchema),
  photos: z.array(catalogPhotoSchema),
});
export type BeginResult = z.infer<typeof beginResultSchema>;

/** What release_read returns (demo and publish builds). */
export const readResultSchema = z.strictObject({
  siteId: z.guid(),
  slug: z.string().regex(SITE_SLUG),
  companyId: z.guid(),
  catalogVersion: z.number().int().nonnegative(),
  mode: z.enum(["demo", "production"]),
  liveReleaseId: z.string().regex(RELEASE_ID).nullable(),
  liveCommitSha: z.string().regex(COMMIT_SHA).nullable(),
  hostnames: z.array(z.string()),
  services: z.array(catalogServiceSchema),
  photos: z.array(catalogPhotoSchema),
});
export type ReadResult = z.infer<typeof readResultSchema>;

/**
 * The catalog file handed to the build's build-snapshot.ts. That script may be older than this
 * tooling (a catalog update builds the live commit), so the file carries a format version and the
 * reader ignores fields it doesn't know (`photos`, `catalogVersion`, …).
 */
export const CATALOG_FORMAT = 1;
export const catalogFileSchema = z.looseObject({
  catalogFormat: z.literal(CATALOG_FORMAT),
  slug: z.string().regex(SITE_SLUG),
  catalogVersion: z.number().int().nonnegative(),
  services: z.array(catalogServiceSchema),
  photos: z.array(catalogPhotoSchema),
});
export type CatalogFile = z.infer<typeof catalogFileSchema>;

export async function read(target: SupabaseTarget, site: string): Promise<ReadResult> {
  const result = readResultSchema.parse(await rpc(target, "release_read", { p_slug: site }));
  if (result.slug !== site) throw new Error("release_read returned another site");
  return result;
}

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
export function computeMetrics(
  started: Pick<BeginResult, "lastChangeAt" | "queuedAt">,
  timings: Timings,
) {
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
    actor: string;
    started: Pick<BeginResult, "lastChangeAt" | "queuedAt" | "catalogVersion">;
    timings: Timings;
  },
): Promise<{ stillPending: boolean; metrics: ReturnType<typeof computeMetrics> }> {
  validateRelease(args.release);
  validateActor(args.actor);
  const metrics = computeMetrics(args.started, args.timings);
  const result = z.strictObject({ stillPending: z.boolean() }).parse(
    await rpc(target, "catalog_update_finish", {
      p_slug: args.site,
      p_run_id: args.runId,
      p_release_id: args.release,
      p_commit_sha: args.commit,
      p_catalog_version: args.started.catalogVersion,
      p_metrics: metrics,
      p_actor: args.actor,
    }),
  );
  return { stillPending: result.stillPending, metrics };
}

export async function fail(target: SupabaseTarget, site: string, runId: number): Promise<boolean> {
  return z
    .boolean()
    .parse(await rpc(target, "catalog_update_fail", { p_slug: site, p_run_id: runId }));
}

// Recording releases ---------------------------------------------------------------------------------

/** What publish mirrors from site.json (scripts/release/publish-plan.ts writes the file). */
export const siteSettingsSchema = z.strictObject({
  hostnames: z.array(z.string()).min(1),
  modules: z.record(z.string(), z.strictObject({ enabled: z.boolean() })),
  turnstileGroup: z.string().nullable(),
  // P1-13: record_release mirrors these into sites.notify_visitor and sites.reply_to_email.
  notifications: z.strictObject({
    visitorConfirmation: z.boolean(),
    replyTo: z.email().nullable(),
  }),
});
export type SiteSettings = z.infer<typeof siteSettingsSchema>;

export const recordResultSchema = z.strictObject({
  release: z.string().regex(RELEASE_ID),
  kind: z.enum(["demo", "production"]),
  publishNumber: z.number().int().positive().nullable(),
  previousRelease: z.string().regex(RELEASE_ID).nullable(),
  stillPending: z.boolean(),
});
export type RecordResult = z.infer<typeof recordResultSchema>;

export type RecordArgs = {
  site: string;
  release: string;
  kind: "demo" | "production";
  commit: string;
  catalogVersion: number;
  runId: number;
  actor: string;
  engineVersion: string;
  /** The `section@_v` list the snapshot used (plan §18.2). */
  sections: string[];
  note: string | null;
  settings: SiteSettings | null;
};

export async function record(target: SupabaseTarget, args: RecordArgs): Promise<RecordResult> {
  validateSite(args.site);
  validateRelease(args.release);
  validateActor(args.actor);
  if (!COMMIT_SHA.test(args.commit)) throw new Error("invalid commit");
  if (args.kind === "production") {
    if (args.note === null) throw new Error("publishing needs an approval note");
    if (args.settings === null) throw new Error("publishing needs the site settings");
  } else if (args.settings !== null) {
    throw new Error("site settings are for production only");
  }
  return recordResultSchema.parse(
    await rpc(target, "record_release", {
      p_slug: args.site,
      p_release_id: args.release,
      p_kind: args.kind,
      p_commit_sha: args.commit,
      p_catalog_version: args.catalogVersion,
      p_run_id: args.runId,
      p_actor: args.actor,
      p_engine_version: args.engineVersion,
      p_component_manifest: args.sections,
      p_note: args.note,
      p_site: args.settings,
    }),
  );
}

/** Hostnames in `hosts` that another site already owns (checked before any switch). */
export async function hostnameConflicts(
  target: SupabaseTarget,
  site: string,
  hosts: string[],
): Promise<string[]> {
  return z.array(z.string()).parse(
    await rpc(target, "release_hostname_conflicts", {
      p_slug: validateSite(site),
      p_hostnames: hosts,
    }),
  );
}

export const historySchema = z.array(
  z.strictObject({
    release_id: z.string().regex(RELEASE_ID),
    kind: z.enum(["production", "catalog_update"]),
    commit_sha: z.string().regex(COMMIT_SHA),
    catalog_version: z.number().int().nonnegative(),
    publish_number: z.number().int().positive().nullable(),
    is_live: z.boolean(),
    created_at: z.string(),
  }),
);
export type History = z.infer<typeof historySchema>;

export async function history(target: SupabaseTarget, site: string): Promise<History> {
  return historySchema.parse(
    await rpc(target, "release_history", { p_slug: validateSite(site), p_limit: 100 }),
  );
}

/**
 * The release a rollback switches to: the one asked for (it must be in the history and not live),
 * or by default the newest release older than the live one.
 */
export function rollbackTarget(releases: History, requested: string | null): History[number] {
  const live = releases.findIndex((r) => r.is_live);
  if (requested !== null) {
    const found = releases.find((r) => r.release_id === requested);
    if (!found) throw new Error(`${requested} is not a published release of this site`);
    if (found.is_live) throw new Error(`${requested} is already live`);
    return found;
  }
  if (live === -1) throw new Error("the site has no live release to roll back from");
  const previous = releases[live + 1];
  if (!previous) throw new Error("there is no earlier release to roll back to");
  return previous;
}

export async function rollback(
  target: SupabaseTarget,
  args: { site: string; release: string; runId: number; actor: string; note: string | null },
): Promise<{ release: string; previousRelease: string | null; commitSha: string }> {
  validateSite(args.site);
  validateRelease(args.release);
  validateActor(args.actor);
  return z
    .strictObject({
      release: z.string().regex(RELEASE_ID),
      previousRelease: z.string().regex(RELEASE_ID).nullable(),
      commitSha: z.string().regex(COMMIT_SHA),
    })
    .parse(
      await rpc(target, "record_rollback", {
        p_slug: args.site,
        p_release_id: args.release,
        p_run_id: args.runId,
        p_actor: args.actor,
        p_note: args.note,
      }),
    );
}

export async function failure(
  target: SupabaseTarget,
  args: {
    site: string;
    kind: "demo" | "publish" | "rollback";
    runId: number;
    actor: string;
    release: string | null;
  },
): Promise<boolean> {
  validateSite(args.site);
  validateActor(args.actor);
  if (args.release !== null) validateRelease(args.release);
  return z.boolean().parse(
    await rpc(target, "record_release_failure", {
      p_slug: args.site,
      p_kind: args.kind,
      p_run_id: args.runId,
      p_actor: args.actor,
      p_release_id: args.release,
    }),
  );
}

// CLI ------------------------------------------------------------------------------------------------

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8")) as unknown;
}

/** Canned answers for --dry-run, so each command runs its whole path without a database. */
function dryRunAnswers(site: string): Record<string, unknown> {
  const services = [{ id: "00000000-0000-4000-8000-000000000001", name: { en: "Dry run" } }];
  const catalog = {
    services: services.map((s) => ({ ...s, category: null, featured: false, sort: 1 })),
    photos: [],
  };
  return {
    release_read: {
      siteId: "00000000-0000-4000-8000-000000000000",
      slug: site,
      companyId: "00000000-0000-4000-8000-000000000000",
      catalogVersion: 0,
      mode: "demo",
      liveReleaseId: null,
      liveCommitSha: null,
      hostnames: [],
      ...catalog,
    },
    record_release: null,
    release_history: [],
    record_release_failure: true,
    catalog_update_fail: true,
  };
}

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
      kind: { type: "string" },
      out: { type: "string" },
      catalog: { type: "string" },
      snapshot: { type: "string" },
      "site-settings": { type: "string" },
      timings: { type: "string" },
      "expect-company": { type: "string" },
      plan: { type: "string" },
      "dry-run": { type: "boolean", default: false },
    },
    strict: true,
  });
  const print = (value: unknown) => console.log(JSON.stringify(value));
  const target = (site: string): SupabaseTarget =>
    values["dry-run"]
      ? dryRunTarget(dryRunAnswers(site), (line) => console.error(line))
      : supabaseTarget(process.env);
  const actor = () => validateActor(process.env.GITHUB_ACTOR);

  switch (command) {
    case "validate": {
      print(validateInputs(values));
      return;
    }
    case "read": {
      const site = validateSite(values.site);
      if (!values.out) throw new Error("--out is required");
      const result = await read(target(site), site);
      // The design names its company; publishing it onto another company's catalog is refused.
      const expected = values["expect-company"];
      if (expected !== undefined && expected !== "null" && expected !== result.companyId) {
        throw new Error(`site.json companyId is not the company of ${site} in this project`);
      }
      const file: CatalogFile = {
        catalogFormat: CATALOG_FORMAT,
        slug: result.slug,
        catalogVersion: result.catalogVersion,
        services: result.services,
        photos: result.photos,
      };
      writeFileSync(values.out, `${JSON.stringify(file, null, 2)}\n`);
      print({
        companyId: result.companyId,
        catalogVersion: result.catalogVersion,
        mode: result.mode,
        liveReleaseId: result.liveReleaseId,
        hostnames: result.hostnames,
        services: result.services.length,
        photos: result.photos.length,
      });
      return;
    }
    case "begin": {
      const { site, commit } = validateInputs({ ...values, reason: "manual" });
      if (!values.out) throw new Error("--out is required");
      const started = await begin(target(site), site, commit, parseRunId(values["run-id"]));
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
      const started = beginResultSchema
        .extend({ catalogFormat: z.literal(CATALOG_FORMAT) })
        .parse(readJson(values.catalog));
      const timings = timingsSchema.parse(readJson(values.timings));
      print(
        await finish(target(site), {
          site,
          commit,
          runId: parseRunId(values["run-id"]),
          release: values.release,
          actor: actor(),
          started,
          timings,
        }),
      );
      return;
    }
    case "fail": {
      const site = validateSite(values.site);
      print({ marked: await fail(target(site), site, parseRunId(values["run-id"])) });
      return;
    }
    case "record": {
      const site = validateSite(values.site);
      const kind = z.enum(["demo", "production"]).parse(values.kind);
      if (!values.catalog || !values.snapshot)
        throw new Error("--catalog and --snapshot are required");
      const catalog = catalogFileSchema.parse(readJson(values.catalog));
      const snapshot = parseSnapshot(readJson(values.snapshot));
      if (catalog.slug !== site || snapshot.site.slug !== site) {
        throw new Error("the catalog or snapshot is for another site");
      }
      const settings =
        kind === "production"
          ? siteSettingsSchema.parse(readJson(values["site-settings"] ?? ""))
          : null;
      const args: RecordArgs = {
        site,
        release: validateRelease(values.release),
        kind,
        commit: values.commit ?? "",
        catalogVersion: catalog.catalogVersion,
        runId: parseRunId(values["run-id"]),
        actor: actor(),
        engineVersion: snapshot.engineVersion,
        sections: snapshot.sections,
        note: validateNote(process.env.APPROVAL_NOTE, kind === "production"),
        settings,
      };
      if (values["dry-run"]) {
        console.error(JSON.stringify({ dryRun: true, rpc: "record_release", args }));
        print({ release: args.release, kind, dryRun: true });
        return;
      }
      print(await record(target(site), args));
      return;
    }
    case "conflicts": {
      const site = validateSite(values.site);
      const plan = z
        .object({ pointers: z.array(z.object({ host: z.string() })) })
        .parse(readJson(values.plan ?? ""));
      const conflicts = await hostnameConflicts(
        target(site),
        site,
        plan.pointers.map((p) => p.host),
      );
      print({ conflicts });
      if (conflicts.length > 0) {
        throw new Error(`hostnames owned by another site: ${conflicts.join(", ")}`);
      }
      return;
    }
    case "history": {
      const site = validateSite(values.site);
      print(await history(target(site), site));
      return;
    }
    case "rollback-target": {
      const site = validateSite(values.site);
      const requested =
        values.release === undefined || values.release === ""
          ? null
          : validateRelease(values.release);
      const releases = await history(target(site), site);
      const chosen = rollbackTarget(releases, requested);
      print({
        release: chosen.release_id,
        commit: chosen.commit_sha,
        kind: chosen.kind,
        from: releases.find((r) => r.is_live)?.release_id ?? null,
      });
      return;
    }
    case "rollback": {
      const site = validateSite(values.site);
      print(
        await rollback(target(site), {
          site,
          release: validateRelease(values.release),
          runId: parseRunId(values["run-id"]),
          actor: actor(),
          note: validateNote(process.env.ROLLBACK_NOTE, false),
        }),
      );
      return;
    }
    case "failure": {
      const site = validateSite(values.site);
      const kind = z.enum(["demo", "publish", "rollback"]).parse(values.kind);
      print({
        logged: await failure(target(site), {
          site,
          kind,
          runId: parseRunId(values["run-id"]),
          actor: actor(),
          release: values.release ?? null,
        }),
      });
      return;
    }
    default:
      throw new Error(
        "usage: supabase.ts validate|read|begin|finish|fail|record|conflicts|history|rollback-target|rollback|failure …",
      );
  }
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
