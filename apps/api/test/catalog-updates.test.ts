import { describe, expect, it } from "vitest";
import {
  createDispatcher,
  runCatalogUpdates,
  type DispatchInputs,
  type LogEntry,
} from "../src/catalog-updates";
import type { CatalogUpdateConfig } from "../src/config";
import { GitHubError } from "../src/github";
import { SupabaseError, type Supabase } from "../src/supabase";

const SHA_A = "a".repeat(40);
const SHA_B = "b".repeat(40);

type RpcCall = { fn: string; args: Record<string, unknown> };

/** A fake database: the claim answers with `claimed`; every call is recorded. */
function fakeSupabase(claimed: unknown, failOn: string[] = []) {
  const calls: RpcCall[] = [];
  const supabase: Supabase = {
    async rpc(fn, args) {
      calls.push({ fn, args: args as Record<string, unknown> });
      if (failOn.includes(fn)) throw new SupabaseError(fn, 503, "PGRST002", "schema cache");
      if (fn === "claim_due_catalog_updates") return claimed;
      return true;
    },
  };
  return { calls, supabase };
}

function fakeDispatcher(results: Record<string, number | null | Error>) {
  const dispatched: DispatchInputs[] = [];
  return {
    dispatched,
    dispatcher: {
      async dispatch(inputs: DispatchInputs) {
        dispatched.push(inputs);
        const result = results[inputs.site];
        if (result instanceof Error) throw result;
        return { runId: result ?? null };
      },
    },
  };
}

function logger() {
  const entries: LogEntry[] = [];
  return { entries, log: (entry: LogEntry) => entries.push(entry) };
}

const siteA = { site_id: "id-a", slug: "site-a", commit_sha: SHA_A };
const siteB = { site_id: "id-b", slug: "site-b", commit_sha: SHA_B };

describe("runCatalogUpdates (one cron tick)", () => {
  it("does nothing when no site is due", async () => {
    const { calls, supabase } = fakeSupabase([]);
    const { dispatched, dispatcher } = fakeDispatcher({});
    const { entries, log } = logger();
    await expect(runCatalogUpdates({ supabase, dispatcher, log })).resolves.toEqual({
      claimed: 0,
      dispatched: 0,
      released: 0,
      failed: 0,
      skipped: 0,
    });
    expect(calls).toEqual([{ fn: "claim_due_catalog_updates", args: { p_limit: 10 } }]);
    expect(dispatched).toEqual([]);
    expect(entries).toEqual([]);
  });

  it("dispatches each claimed site with its live commit and records the run", async () => {
    const { calls, supabase } = fakeSupabase([siteA, siteB]);
    const { dispatched, dispatcher } = fakeDispatcher({ "site-a": 101, "site-b": 102 });
    const { log } = logger();
    await expect(runCatalogUpdates({ supabase, dispatcher, log })).resolves.toMatchObject({
      claimed: 2,
      dispatched: 2,
      released: 0,
    });
    expect(dispatched).toEqual([
      { site: "site-a", commit: SHA_A, reason: "catalog-change" },
      { site: "site-b", commit: SHA_B, reason: "catalog-change" },
    ]);
    expect(calls.slice(1)).toEqual([
      { fn: "record_catalog_update_dispatch", args: { p_site_id: "id-a", p_run_id: 101 } },
      { fn: "record_catalog_update_dispatch", args: { p_site_id: "id-b", p_run_id: 102 } },
    ]);
  });

  it("gives the claim back after a passing failure, and carries on with the next site", async () => {
    const { calls, supabase } = fakeSupabase([siteA, siteB]);
    const { dispatcher } = fakeDispatcher({
      "site-a": new GitHubError("workflow dispatch", 503, "Service Unavailable"),
      "site-b": 102,
    });
    const { entries, log } = logger();
    await expect(runCatalogUpdates({ supabase, dispatcher, log })).resolves.toMatchObject({
      dispatched: 1,
      released: 1,
      failed: 0,
    });
    expect(calls.slice(1)).toEqual([
      { fn: "release_catalog_update_claim", args: { p_site_id: "id-a" } },
      { fn: "record_catalog_update_dispatch", args: { p_site_id: "id-b", p_run_id: 102 } },
    ]);
    expect(entries[0]).toEqual({
      event: "catalog_update_dispatch_failed",
      site: "site-a",
      permanent: false,
      error: "GitHubError: workflow dispatch failed: HTTP 503 Service Unavailable",
    });
  });

  it.each([401, 404, 422])(
    "marks the site failed when GitHub refuses for good (%i), so it is not retried every minute",
    async (status) => {
      const { calls, supabase } = fakeSupabase([siteA]);
      const { dispatcher } = fakeDispatcher({
        "site-a": new GitHubError("workflow dispatch", status, "No ref found for: basith/p0-05"),
      });
      await expect(
        runCatalogUpdates({ supabase, dispatcher, log: () => {} }),
      ).resolves.toMatchObject({
        released: 0,
        failed: 1,
      });
      expect(calls.slice(1)).toEqual([
        { fn: "fail_catalog_update_claim", args: { p_site_id: "id-a" } },
      ]);
    },
  );

  it.each([403, 429, 500])("treats %i as passing (rate limits, outages)", async (status) => {
    const { calls, supabase } = fakeSupabase([siteA]);
    const { dispatcher } = fakeDispatcher({
      "site-a": new GitHubError("workflow dispatch", status, "try later"),
    });
    await runCatalogUpdates({ supabase, dispatcher, log: () => {} });
    expect(calls.slice(1).map((c) => c.fn)).toEqual(["release_catalog_update_claim"]);
  });

  it("never logs credentials, whatever fails", async () => {
    const secret = "sb_secret_dummyvalue";
    const token = "ghs_dummy";
    const { supabase } = fakeSupabase([siteA, siteB], ["record_catalog_update_dispatch"]);
    const { dispatcher } = fakeDispatcher({
      "site-a": new GitHubError("installation token", 401, "Bad credentials"),
      "site-b": 102,
    });
    const { entries, log } = logger();
    await runCatalogUpdates({ supabase, dispatcher, log });
    const logged = JSON.stringify(entries);
    expect(logged).not.toContain(secret);
    expect(logged).not.toContain(token);
    expect(logged).not.toMatch(/sb_secret_|ghs_|BEGIN PRIVATE/);
  });

  it("never gives back the claim of a run that started, even if recording it fails", async () => {
    const { calls, supabase } = fakeSupabase([siteA], ["record_catalog_update_dispatch"]);
    const { dispatcher } = fakeDispatcher({ "site-a": 101 });
    const { entries, log } = logger();
    await expect(runCatalogUpdates({ supabase, dispatcher, log })).resolves.toMatchObject({
      dispatched: 1,
      released: 0,
    });
    expect(calls.map((c) => c.fn)).not.toContain("release_catalog_update_claim");
    expect(entries.map((e) => e.event)).toContain("catalog_update_record_failed");
  });

  it("skips a claimed row whose slug or commit is not safe to pass to a workflow", async () => {
    const { supabase } = fakeSupabase([
      { site_id: "id-x", slug: "../x", commit_sha: SHA_A },
      { site_id: "id-y", slug: "site-y", commit_sha: "main" },
      siteB,
    ]);
    const { dispatched, dispatcher } = fakeDispatcher({ "site-b": 102 });
    const { entries, log } = logger();
    await expect(runCatalogUpdates({ supabase, dispatcher, log })).resolves.toMatchObject({
      claimed: 3,
      skipped: 2,
      dispatched: 1,
    });
    expect(dispatched.map((d) => d.site)).toEqual(["site-b"]);
    expect(entries.filter((e) => e.event === "catalog_update_invalid_claim")).toHaveLength(2);
  });

  it("lets a failed claim surface (the next tick retries; nothing was marked)", async () => {
    const { supabase } = fakeSupabase([], ["claim_due_catalog_updates"]);
    const { dispatcher } = fakeDispatcher({});
    await expect(runCatalogUpdates({ supabase, dispatcher, log: () => {} })).rejects.toThrow(
      "claim_due_catalog_updates failed: HTTP 503 PGRST002",
    );
  });
});

describe("createDispatcher (as the GitHub App)", () => {
  async function config(): Promise<CatalogUpdateConfig> {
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
      supabaseUrl: "https://abcdefghijklmnopqrst.supabase.co",
      supabaseSecretKey: "sb_secret_dummyvalue",
      repository: { owner: "alahillah-org", name: "alahillah-studio" },
      workflow: "catalog-update.yml",
      ref: "basith/p0-05",
      appClientId: "Iv23liTESTCLIENT",
      appInstallationId: "123",
      appPrivateKey: `${dashes}BEGIN PRIVATE KEY${dashes}\n${der.toString("base64")}\n${dashes}END PRIVATE KEY${dashes}`,
    };
  }

  it("mints one installation token per tick and dispatches every site with it", async () => {
    const requests: string[] = [];
    const fetchFn = async (url: string) => {
      requests.push(url);
      if (url.endsWith("/access_tokens")) {
        return new Response(
          JSON.stringify({
            token: "ghs_dummy",
            permissions: { actions: "write", metadata: "read" },
            repositories: [{ full_name: "alahillah-org/alahillah-studio" }],
          }),
          { status: 201 },
        );
      }
      return new Response(JSON.stringify({ workflow_run_id: 7 }), { status: 200 });
    };
    const dispatcher = createDispatcher(await config(), fetchFn, () => 1_800_000_000);
    const inputs = { commit: SHA_A, reason: "catalog-change" } as const;
    await expect(dispatcher.dispatch({ site: "site-a", ...inputs })).resolves.toEqual({ runId: 7 });
    await expect(dispatcher.dispatch({ site: "site-b", ...inputs })).resolves.toEqual({ runId: 7 });
    expect(requests.filter((u) => u.endsWith("/access_tokens"))).toHaveLength(1);
    expect(requests.filter((u) => u.endsWith("/dispatches"))).toHaveLength(2);
  });

  it("does not retry a failed token mint within the tick", async () => {
    let mints = 0;
    const fetchFn = async () => {
      mints++;
      return new Response(JSON.stringify({ message: "Bad credentials" }), { status: 401 });
    };
    const dispatcher = createDispatcher(await config(), fetchFn, () => 1_800_000_000);
    const inputs = { commit: SHA_A, reason: "catalog-change" } as const;
    await expect(dispatcher.dispatch({ site: "site-a", ...inputs })).rejects.toThrow(/HTTP 401/);
    await expect(dispatcher.dispatch({ site: "site-b", ...inputs })).rejects.toThrow(/HTTP 401/);
    expect(mints).toBe(1);
  });
});
