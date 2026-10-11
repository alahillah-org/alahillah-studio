// The scheduled jobs: which cron runs what, the catalog-update tick (acceptance criterion 4, with
// the database's claim faked; api.db.test.ts runs it against the local stack), and the daily
// purges and alerts, each step independent of the others.
import { RpcError, type Rpc, type Storage } from "@alahillah/data/server";
import { describe, expect, it } from "vitest";
import type { Bindings } from "../src/env";
import { CRONS, runScheduled, type ScheduledDeps } from "../src/scheduled";
import { EMAIL_CONFIG, fakeStore, item } from "./notifications-support";
import { fakeLog, NOW } from "./support";

type Call = { fn: string; args: Record<string, unknown> };

function fakeRpc(answers: Record<string, unknown | Error>) {
  const calls: Call[] = [];
  const rpc: Rpc = {
    async rpc(fn, args) {
      calls.push({ fn, args: args as Record<string, unknown> });
      const answer = answers[fn];
      if (answer instanceof Error) throw answer;
      return answer ?? null;
    },
  };
  return { calls, rpc };
}

function fakeStorage(fail = false) {
  const removed: { bucket: string; paths: readonly string[] }[] = [];
  const storage: Storage = {
    async remove(bucket, paths) {
      if (fail) throw new RpcError("storage remove photos", 500, null, "down");
      removed.push({ bucket, paths });
      return [...paths];
    },
  };
  return { removed, storage };
}

const DISABLED: Bindings = { GITHUB_APP_CLIENT_ID: "", GITHUB_APP_INSTALLATION_ID: "" };

function deps(overrides: Partial<ScheduledDeps> & { log: ScheduledDeps["log"] }): ScheduledDeps {
  return {
    env: DISABLED,
    rpc: null,
    storage: null,
    configProblems: [],
    notifications: { status: "disabled" },
    fetch: async () => {
      throw new Error("no network in tests");
    },
    now: () => NOW,
    ...overrides,
  };
}

describe("runScheduled", () => {
  it("knows exactly the three schedules", () => {
    expect(CRONS).toEqual({
      catalogUpdates: "* * * * *",
      outbox: "*/5 * * * *",
      daily: "0 23 * * *",
    });
  });

  it("logs a schedule it doesn't know (wrangler dev without ?cron=)", async () => {
    const { lines, log } = fakeLog();
    await runScheduled("", deps({ log }));
    expect(lines).toEqual(['{"level":"warn","event":"scheduled_unknown_cron","cron":""}']);
  });

  it("does nothing every minute while the catalog-update dispatch is off on purpose", async () => {
    const { lines, log } = fakeLog();
    const { calls, rpc } = fakeRpc({});
    await runScheduled(CRONS.catalogUpdates, deps({ log, rpc }));
    expect(calls).toEqual([]);
    expect(lines).toEqual([]);
  });

  it("reports a half-configured dispatch by name, every minute", async () => {
    const { lines, log } = fakeLog();
    const { calls, rpc } = fakeRpc({});
    await runScheduled(
      CRONS.catalogUpdates,
      deps({ log, rpc, env: { GITHUB_APP_CLIENT_ID: "Iv23liTESTCLIENT" } }),
    );
    expect(calls).toEqual([]);
    expect(lines[0]).toContain('"event":"catalog_update_not_configured"');
    expect(lines[0]).toContain("GITHUB_APP_INSTALLATION_ID");
  });

  it("does nothing with the outbox while email is off on purpose (no Resend key)", async () => {
    const { lines, log } = fakeLog();
    await runScheduled(CRONS.outbox, deps({ log }));
    expect(lines).toEqual([]);
  });

  it("reports half-configured email by name every 5 minutes, and sends nothing", async () => {
    const { lines, log } = fakeLog();
    await runScheduled(
      CRONS.outbox,
      deps({ log, notifications: { status: "invalid", problems: ["TEST_INBOX", "EMAIL_FROM"] } }),
    );
    expect(lines).toEqual([
      '{"level":"error","event":"email_not_configured","problems":"TEST_INBOX,EMAIL_FROM"}',
    ]);
  });

  it("dispatches a batch of 15 every 5 minutes and logs the tick", async () => {
    const { lines, log } = fakeLog();
    const { store, claims, sent } = fakeStore([item("a")]);
    await runScheduled(
      CRONS.outbox,
      deps({
        log,
        notifications: {
          status: "ready",
          services: {
            config: EMAIL_CONFIG,
            rpc: fakeRpc({}).rpc,
            store,
            sender: { send: async () => ({ kind: "sent", providerId: "p-1" }) },
            alerts: { notificationDead: async () => {}, send: async () => {} },
          },
        },
      }),
    );
    expect(claims).toEqual([{ limit: 15, maxAttempts: 6 }]);
    expect(sent).toEqual([{ id: "a", providerId: "p-1" }]);
    expect(lines).toEqual([
      '{"level":"info","event":"outbox_tick","claimed":1,"sent":1,"retrying":0,"dead":0,"blocked":0}',
    ]);
  });
});

describe("the catalog-update tick (acceptance criterion 4)", () => {
  async function config(): Promise<Bindings> {
    const keys = await crypto.subtle.generateKey(
      {
        name: "RSASSA-PKCS1-v1_5",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      },
      true,
      ["sign", "verify"],
    );
    const der = Buffer.from(await crypto.subtle.exportKey("pkcs8", keys.privateKey));
    const dashes = "-".repeat(5); // assembled at run time; see test/github.test.ts
    return {
      SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
      SUPABASE_SECRET_KEY: "sb_secret_dummyvalue",
      GITHUB_REPOSITORY: "alahillah-org/alahillah-studio",
      GITHUB_WORKFLOW: "catalog-update.yml",
      GITHUB_REF: "main",
      GITHUB_APP_CLIENT_ID: "Iv23liTESTCLIENT",
      GITHUB_APP_INSTALLATION_ID: "123",
      GITHUB_APP_PRIVATE_KEY: `${dashes}BEGIN PRIVATE KEY${dashes}\n${der.toString("base64")}\n${dashes}END PRIVATE KEY${dashes}`,
    };
  }

  it("dispatches exactly the sites the database claims, once each, on main", async () => {
    const { lines, log } = fakeLog();
    const { calls, rpc } = fakeRpc({
      claim_due_catalog_updates: [
        {
          site_id: "00000000-0000-4000-e000-00000000000a",
          slug: "company-a",
          commit_sha: "a".repeat(40),
        },
      ],
      record_catalog_update_dispatch: true,
    });
    const dispatches: Record<string, unknown>[] = [];
    const fetch = async (url: string, init?: RequestInit) => {
      if (url.endsWith("/access_tokens")) {
        return Response.json(
          {
            token: "ghs_dummy",
            permissions: { actions: "write", metadata: "read" },
            repositories: [{ full_name: "alahillah-org/alahillah-studio" }],
          },
          { status: 201 },
        );
      }
      dispatches.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return Response.json({ workflow_run_id: 501 });
    };
    await runScheduled(CRONS.catalogUpdates, deps({ log, rpc, fetch, env: await config() }));
    expect(dispatches).toEqual([
      {
        ref: "main",
        inputs: { site: "company-a", commit: "a".repeat(40), reason: "catalog-change" },
      },
    ]);
    expect(calls.map((call) => call.fn)).toEqual([
      "claim_due_catalog_updates",
      "record_catalog_update_dispatch",
    ]);
    expect(lines.at(-1)).toBe(
      '{"level":"info","event":"catalog_update_tick","claimed":1,"dispatched":1,"released":0,"failed":0,"skipped":0}',
    );
  });

  it("logs a failing claim by its class name instead of losing it", async () => {
    const { lines, log } = fakeLog();
    const { rpc } = fakeRpc({
      claim_due_catalog_updates: new RpcError("claim_due_catalog_updates", 503, "PGRST002", "x"),
    });
    await runScheduled(CRONS.catalogUpdates, deps({ log, rpc, env: await config() }));
    expect(lines).toEqual([
      '{"level":"error","event":"scheduled_failed","cron":"* * * * *","error":"RpcError"}',
    ]);
  });

  it("dispatches nothing when the database claims nothing (a build is running, or nothing is due)", async () => {
    const { lines, log } = fakeLog();
    const { calls, rpc } = fakeRpc({ claim_due_catalog_updates: [] });
    let fetched = 0;
    const fetch = async () => {
      fetched++;
      return new Response(null, { status: 500 });
    };
    await runScheduled(CRONS.catalogUpdates, deps({ log, rpc, fetch, env: await config() }));
    expect(calls.map((call) => call.fn)).toEqual(["claim_due_catalog_updates"]);
    expect(fetched).toBe(0);
    expect(lines).toEqual([]);
  });
});

describe("the daily job", () => {
  const purged = {
    services: 2,
    serviceCategories: 1,
    photos: 1,
    photoPaths: ["companies/00000000-0000-4000-a000-00000000000a/old.jpg"],
  };

  it("purges catalog items and their files, test requests, and reports failing sites", async () => {
    const { lines, log } = fakeLog();
    const { calls, rpc } = fakeRpc({
      purge_deleted_catalog_items: purged,
      confirm_photo_files_deleted: 1,
      purge_test_requests: 3,
      catalog_update_alerts: [
        {
          site_id: "x",
          slug: "company-a",
          reason: "failing",
          count: 3,
          since: "2026-10-04T10:00:00Z",
        },
      ],
    });
    const { removed, storage } = fakeStorage();
    await runScheduled(CRONS.daily, deps({ log, rpc, storage }));
    expect(removed).toEqual([{ bucket: "photos", paths: purged.photoPaths }]);
    expect(calls).toEqual([
      { fn: "purge_deleted_catalog_items", args: {} },
      { fn: "confirm_photo_files_deleted", args: { p_paths: purged.photoPaths } },
      { fn: "purge_test_requests", args: {} },
      { fn: "catalog_update_alerts", args: { p_min_failures: 3 } },
    ]);
    expect(lines).toEqual([
      '{"level":"warn","event":"catalog_updates_disabled"}',
      // Email off on purpose (no Resend key): reported once a day, like the catalog updates.
      '{"level":"warn","event":"email_disabled"}',
      '{"level":"info","event":"daily_catalog_purge","services":2,"categories":1,"photos":1,"filesQueued":1,"filesDeleted":1,"filesConfirmed":1}',
      '{"level":"info","event":"daily_test_request_purge","requests":3}',
      '{"level":"error","event":"alert_catalog_update","site":"company-a","reason":"failing","count":3}',
    ]);
  });

  it("keeps the photo keys queued when Storage fails, and still runs the other steps", async () => {
    const { lines, log } = fakeLog();
    const { calls, rpc } = fakeRpc({
      purge_deleted_catalog_items: purged,
      purge_test_requests: 0,
      catalog_update_alerts: [],
    });
    const { storage } = fakeStorage(true);
    await runScheduled(CRONS.daily, deps({ log, rpc, storage }));
    expect(calls.map((call) => call.fn)).toEqual([
      "purge_deleted_catalog_items",
      "purge_test_requests",
      "catalog_update_alerts",
    ]);
    expect(lines).toContain(
      '{"level":"error","event":"daily_step_failed","step":"catalog_purge","error":"RpcError"}',
    );
  });

  it("runs the later steps when the first one fails", async () => {
    const { lines, log } = fakeLog();
    const { calls, rpc } = fakeRpc({
      purge_deleted_catalog_items: new RpcError("purge_deleted_catalog_items", 503, null, "x"),
      purge_test_requests: 0,
      catalog_update_alerts: [],
    });
    await runScheduled(CRONS.daily, deps({ log, rpc, storage: fakeStorage().storage }));
    expect(calls.map((call) => call.fn)).toEqual([
      "purge_deleted_catalog_items",
      "purge_test_requests",
      "catalog_update_alerts",
    ]);
    expect(lines.filter((line) => line.includes("daily_step_failed"))).toHaveLength(1);
  });

  it("reports a missing Supabase configuration by the settings' names", async () => {
    const { lines, log } = fakeLog();
    await runScheduled(
      CRONS.daily,
      deps({ log, configProblems: ["API_ENV", "SUPABASE_SECRET_KEY"] }),
    );
    expect(lines).toContain(
      '{"level":"error","event":"daily_not_configured","problems":"API_ENV,SUPABASE_SECRET_KEY"}',
    );
  });
});
