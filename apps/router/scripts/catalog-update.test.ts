import { describe, expect, it } from "vitest";
import {
  begin,
  computeMetrics,
  fail,
  finish,
  parseRunId,
  rpc,
  supabaseTarget,
  validateInputs,
  type BeginResult,
  type SupabaseTarget,
} from "./catalog-update.ts";

const SHA = "0123456789abcdef0123456789abcdef01234567";
const KEY = "sb_secret_dummy";
const URL_OK = "https://abcdefghijklmnopqrst.supabase.co";

type Call = { url: string; init: RequestInit };

function fakeFetch(responses: { status: number; body: unknown }[]) {
  const calls: Call[] = [];
  const fetchFn = async (url: string, init?: RequestInit) => {
    calls.push({ url, init: init ?? {} });
    const next = responses.shift();
    if (!next) throw new Error("unexpected request");
    return new Response(next.body === undefined ? "" : JSON.stringify(next.body), {
      status: next.status,
      headers: { "Content-Type": "application/json" },
    });
  };
  return { calls, fetchFn };
}

function target(responses: { status: number; body: unknown }[]) {
  const { calls, fetchFn } = fakeFetch(responses);
  const t: SupabaseTarget = { url: URL_OK, key: KEY, fetch: fetchFn };
  return { calls, target: t };
}

const started: BeginResult = {
  siteId: "11111111-1111-4111-8111-111111111111",
  slug: "p0-05-test",
  commitSha: SHA,
  catalogVersion: 7,
  lastChangeAt: "2026-10-02T08:00:00.000Z",
  queuedAt: "2026-10-02T08:02:30.000Z",
  services: [
    {
      id: "22222222-2222-4222-8222-222222222222",
      name: { en: "Haircut", ar: "قص الشعر" },
      sort: 1,
    },
  ],
};

describe("validateInputs (workflow dispatch inputs)", () => {
  it("accepts a slug, a full commit SHA and a known reason", () => {
    expect(validateInputs({ site: "p0-05-test", commit: SHA, reason: "catalog-change" })).toEqual({
      site: "p0-05-test",
      commit: SHA,
      reason: "catalog-change",
    });
  });

  it.each(["../x", "P0-05", "a/b", "", "-x", "x-", "a".repeat(64), "p0 05", "p0-05;rm"])(
    "refuses site %j",
    (site) => {
      expect(() => validateInputs({ site, commit: SHA, reason: "manual" })).toThrow(
        "invalid input: site",
      );
    },
  );

  it.each([
    "main",
    "HEAD",
    SHA.slice(0, 7),
    SHA.toUpperCase(),
    `${SHA}0`,
    `${SHA}\n`,
    "refs/heads/main",
  ])("refuses commit %j (only a full lower-case SHA)", (commit) => {
    expect(() => validateInputs({ site: "p0-05-test", commit, reason: "manual" })).toThrow(
      "invalid input: commit",
    );
  });

  it.each([undefined, "", "publish", "Catalog-Change"])("refuses reason %j", (reason) => {
    expect(() => validateInputs({ site: "p0-05-test", commit: SHA, reason })).toThrow(
      "invalid input: reason",
    );
  });

  it("never echoes the bad value", () => {
    expect(() => validateInputs({ site: "$(curl evil)", commit: SHA, reason: "manual" })).toThrow(
      /^invalid input: site$/,
    );
  });
});

describe("parseRunId", () => {
  it("accepts a GitHub run id", () => {
    expect(parseRunId("18234567890")).toBe(18234567890);
  });
  it.each([undefined, "", "0", "-1", "1e3", "12a", "99999999999999999999"])(
    "refuses %j",
    (value) => {
      expect(() => parseRunId(value)).toThrow("invalid run id");
    },
  );
});

describe("supabaseTarget", () => {
  it("accepts the hosted project URL and a secret key", () => {
    const t = supabaseTarget({ SUPABASE_URL: URL_OK, SUPABASE_SECRET_KEY: KEY });
    expect(t.url).toBe(URL_OK);
  });

  it.each([
    "https://evil.example.com",
    "http://abcdefghijklmnopqrst.supabase.co",
    `${URL_OK}/`,
    "",
  ])("refuses SUPABASE_URL %j", (url) => {
    expect(() => supabaseTarget({ SUPABASE_URL: url, SUPABASE_SECRET_KEY: KEY })).toThrow(
      /SUPABASE_URL/,
    );
  });

  it.each(["", "sb_publishable_abc", "eyJhbGciOiJIUzI1NiJ9.x.y"])(
    "refuses a key that is not a secret key, without printing it",
    (key) => {
      expect(() => supabaseTarget({ SUPABASE_URL: URL_OK, SUPABASE_SECRET_KEY: key })).toThrow(
        "SUPABASE_SECRET_KEY is missing or not a secret key",
      );
    },
  );
});

describe("rpc", () => {
  it("posts named arguments with the key only in apikey and a non-browser User-Agent", async () => {
    const { calls, target: t } = target([{ status: 200, body: true }]);
    await expect(rpc(t, "catalog_update_fail", { p_slug: "x", p_run_id: 1 })).resolves.toBe(true);
    const [call] = calls;
    expect(call?.url).toBe(`${URL_OK}/rest/v1/rpc/catalog_update_fail`);
    expect(call?.init.method).toBe("POST");
    const headers = new Headers(call?.init.headers);
    expect(headers.get("apikey")).toBe(KEY);
    expect(headers.get("authorization")).toBeNull();
    expect(headers.get("user-agent")).toMatch(/^alahillah-ci\//);
    expect(JSON.parse(String(call?.init.body))).toEqual({ p_slug: "x", p_run_id: 1 });
  });

  it("reports the database error code and message, never the key", async () => {
    const { target: t } = target([
      {
        status: 400,
        body: { code: "22023", message: "catalog_update_begin: commit is not the live commit" },
      },
    ]);
    const error = await rpc(t, "catalog_update_begin", {}).then(
      () => new Error("expected a failure"),
      (e: unknown) => (e instanceof Error ? e : new Error(String(e))),
    );
    expect(error.message).toBe(
      "catalog_update_begin failed: HTTP 400 22023: catalog_update_begin: commit is not the live commit",
    );
    expect(error.message).not.toContain(KEY);
  });

  it("handles a gateway error without a JSON body", async () => {
    const t: SupabaseTarget = {
      url: URL_OK,
      key: KEY,
      fetch: async () => new Response("Bad Gateway", { status: 502 }),
    };
    await expect(rpc(t, "catalog_update_fail", {})).rejects.toThrow(
      "catalog_update_fail failed: HTTP 502 (no JSON body)",
    );
  });
});

describe("begin", () => {
  it("returns the catalog and checks it is for the requested site and commit", async () => {
    const { calls, target: t } = target([{ status: 200, body: started }]);
    await expect(begin(t, "p0-05-test", SHA, 42)).resolves.toEqual(started);
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      p_slug: "p0-05-test",
      p_commit_sha: SHA,
      p_run_id: 42,
    });
  });

  it("refuses an answer for another site", async () => {
    const { target: t } = target([{ status: 200, body: { ...started, slug: "other-site" } }]);
    await expect(begin(t, "p0-05-test", SHA, 42)).rejects.toThrow(/another site or commit/);
  });

  it("refuses a malformed answer", async () => {
    const { target: t } = target([{ status: 200, body: { ...started, services: "none" } }]);
    await expect(begin(t, "p0-05-test", SHA, 42)).rejects.toThrow();
  });
});

describe("computeMetrics", () => {
  it("splits save → served into stages", () => {
    const jobStartedAt = Date.parse("2026-10-02T08:02:35.000Z");
    const kvWrittenAt = Date.parse("2026-10-02T08:03:45.000Z");
    const metrics = computeMetrics(started, {
      jobStartedAt,
      kvWrittenAt,
      servedSeconds: { en: 0.8, ar: 1.2 },
    });
    expect(metrics).toEqual({
      lastChangeAt: "2026-10-02T08:00:00.000Z",
      queuedAt: "2026-10-02T08:02:30.000Z",
      jobStartedAt: "2026-10-02T08:02:35.000Z",
      kvWrittenAt: "2026-10-02T08:03:45.000Z",
      servedAt: "2026-10-02T08:03:46.200Z",
      latencySeconds: 226.2,
      stages: {
        debounceAndCronSeconds: 150,
        dispatchSeconds: 5,
        buildSeconds: 70,
        switchSeconds: 1.2,
      },
    });
  });

  it("records the run without a latency when waiting for the release timed out", () => {
    const metrics = computeMetrics(started, {
      jobStartedAt: Date.parse("2026-10-02T08:02:35.000Z"),
      kvWrittenAt: Date.parse("2026-10-02T08:03:45.000Z"),
      servedSeconds: { en: 0.8, ar: null },
    });
    expect(metrics.servedAt).toBeNull();
    expect(metrics.latencySeconds).toBeNull();
    expect(metrics.stages.switchSeconds).toBeNull();
    expect(metrics.stages.buildSeconds).toBe(70);
  });

  it("never reports a negative wait when an edit landed after the claim", () => {
    const metrics = computeMetrics(
      { ...started, lastChangeAt: "2026-10-02T08:02:40.000Z" },
      {
        jobStartedAt: Date.parse("2026-10-02T08:02:35.000Z"),
        kvWrittenAt: Date.parse("2026-10-02T08:03:45.000Z"),
        servedSeconds: { en: 1, ar: 1 },
      },
    );
    expect(metrics.stages.debounceAndCronSeconds).toBe(0);
  });

  it("leaves the cron stages empty for a manual run", () => {
    const metrics = computeMetrics(
      { ...started, queuedAt: null, lastChangeAt: null },
      { jobStartedAt: 1_000, kvWrittenAt: 61_000, servedSeconds: { en: 1, ar: 1 } },
    );
    expect(metrics.latencySeconds).toBeNull();
    expect(metrics.stages.debounceAndCronSeconds).toBeNull();
    expect(metrics.stages.dispatchSeconds).toBeNull();
    expect(metrics.stages.buildSeconds).toBe(60);
  });
});

describe("finish and fail", () => {
  it("records the release with the version that was built and the metrics", async () => {
    const { calls, target: t } = target([{ status: 200, body: { stillPending: true } }]);
    const result = await finish(t, {
      site: "p0-05-test",
      commit: SHA,
      runId: 42,
      release: "20261002T080300Z-0123456-42-1",
      started,
      timings: { jobStartedAt: 1_000, kvWrittenAt: 61_000, servedSeconds: { en: 1, ar: 1 } },
    });
    expect(result.stillPending).toBe(true);
    const body = JSON.parse(String(calls[0]?.init.body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      p_slug: "p0-05-test",
      p_run_id: 42,
      p_release_id: "20261002T080300Z-0123456-42-1",
      p_commit_sha: SHA,
      p_catalog_version: 7,
    });
    expect(body.p_metrics).toEqual(result.metrics);
  });

  it("refuses a bad release id before calling the database", async () => {
    const { calls, target: t } = target([]);
    await expect(
      finish(t, {
        site: "p0-05-test",
        commit: SHA,
        runId: 42,
        release: "../escape",
        started,
        timings: { jobStartedAt: 1_000, kvWrittenAt: 61_000, servedSeconds: { en: 1, ar: 1 } },
      }),
    ).rejects.toThrow("invalid release id");
    expect(calls).toHaveLength(0);
  });

  it("marks the run's build failed", async () => {
    const { calls, target: t } = target([{ status: 200, body: false }]);
    await expect(fail(t, "p0-05-test", 42)).resolves.toBe(false);
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ p_slug: "p0-05-test", p_run_id: 42 });
  });
});
