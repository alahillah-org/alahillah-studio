import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { hashPassword } from "@alahillah/router/demo";
import { parseRoute } from "@alahillah/router/route";
import {
  DEMO_KV_GRACE_MS,
  dryRunKv,
  getPointer,
  kvExpiration,
  redactPointer,
  releaseOf,
  setPointer,
  setRedirect,
  siteSlugOf,
  valueUrl,
  withPrevious,
  type KvTarget,
} from "./pointer.ts";

type Call = { url: string; method: string; body: FormData | null; auth: string | null };

/** In-memory stand-in for the KV values endpoint. `lag` = reads that still return the old value. */
function fakeKv(
  initial: Record<string, string> = {},
  options: { lag?: number; failWrite?: boolean } = {},
) {
  const store = new Map(Object.entries(initial));
  const calls: Call[] = [];
  let staleReads = 0;
  let before: string | undefined;
  const target: KvTarget = {
    token: "test-token",
    accountId: "acc",
    namespaceId: "ns",
    fetch: async (url, init) => {
      const method = init?.method ?? "GET";
      const body = init?.body instanceof FormData ? init.body : null;
      calls.push({ url, method, body, auth: new Headers(init?.headers).get("Authorization") });
      // The query string (KV `expiration`) is not part of the key.
      const key = decodeURIComponent(new URL(url).pathname.split("/values/")[1] ?? "");
      if (method === "PUT") {
        if (options.failWrite) return new Response("denied", { status: 403 });
        before = store.get(key);
        store.set(key, String(body?.get("value")));
        staleReads = options.lag ?? 0;
        return new Response("{}");
      }
      if (staleReads > 0) {
        staleReads--;
        return before === undefined ? new Response("", { status: 404 }) : new Response(before);
      }
      const value = store.get(key);
      return value === undefined ? new Response("", { status: 404 }) : new Response(value);
    },
  };
  return { target, store, calls };
}

const context = { note: "second release", actor: "basith", run: "42", sleep: async () => {} };
const r2 = {
  slug: "sample",
  release: "20261001T120000Z-abc1234-42-1",
  mode: "demo" as const,
  defaultLocale: "en" as const,
};

describe("pointer", () => {
  it("encodes the host:<hostname> key into the REST URL", () => {
    const { target } = fakeKv();
    expect(valueUrl(target, "host:a.workers.dev")).toBe(
      "https://api.cloudflare.com/client/v4/accounts/acc/storage/kv/namespaces/ns/values/host%3Aa.workers.dev",
    );
  });

  it("reads a missing pointer as null", async () => {
    expect(await getPointer(fakeKv().target, "a.workers.dev")).toBeNull();
  });

  it("switches the pointer, records the previous release in metadata, and reads it back", async () => {
    const old = JSON.stringify({ slug: "sample", release: "r1", mode: "demo" });
    const kv = fakeKv({ "host:a.workers.dev": old });
    const result = await setPointer(kv.target, "a.workers.dev", r2, context);

    expect(kv.store.get("host:a.workers.dev")).toBe(
      JSON.stringify({
        slug: "sample",
        release: r2.release,
        mode: "demo",
        defaultLocale: "en",
        // P1-12: the replaced release, for the router's _next/static fallback.
        previous: "r1",
      }),
    );
    expect(result.previous).toBe(old);
    expect(result.previousRelease).toBe("r1");
    const put = kv.calls.find((c) => c.method === "PUT");
    expect(put?.auth).toBe("Bearer test-token");
    expect(JSON.parse(String(put?.body?.get("metadata")))).toEqual({
      previous: "r1",
      note: "second release",
      actor: "basith",
      run: "42",
    });
  });

  it("waits for a lagging read-back instead of failing at once", async () => {
    const kv = fakeKv({}, { lag: 2 });
    await expect(setPointer(kv.target, "a.workers.dev", r2, context)).resolves.toMatchObject({
      next: { release: r2.release },
    });
  });

  it("keeps waiting for a read-back that lags for several reads (seen on 2026-10-03)", async () => {
    const kv = fakeKv({}, { lag: 6 });
    const pauses: number[] = [];
    await expect(
      setPointer(kv.target, "a.workers.dev", r2, {
        ...context,
        sleep: async (ms: number) => {
          pauses.push(ms);
        },
      }),
    ).resolves.toMatchObject({ next: { release: r2.release } });
    expect(pauses).toEqual([1_000, 2_000, 4_000, 8_000, 15_000, 15_000]);
  });

  it("fails when the value never reads back", async () => {
    const kv = fakeKv({}, { lag: 99 });
    await expect(setPointer(kv.target, "a.workers.dev", r2, context)).rejects.toThrow(
      /read-back differs/,
    );
  });

  it("reports a write that never reads back as unconfirmed when allowed (P0-05 code review)", async () => {
    const kv = fakeKv({}, { lag: 99 });
    const result = await setPointer(kv.target, "a.workers.dev", r2, {
      ...context,
      allowUnconfirmed: true,
      now: () => 1_700_000_000_000,
    });
    expect(result).toMatchObject({ confirmed: false, wroteAt: 1_700_000_000_000 });
    // The write itself went through: the caller proves the switch by what the router serves.
    expect(JSON.parse(kv.store.get("host:a.workers.dev") ?? "{}").release).toBe(r2.release);
  });

  it("marks a write that reads back as confirmed", async () => {
    const kv = fakeKv({}, { lag: 2 });
    await expect(
      setPointer(kv.target, "a.workers.dev", r2, { ...context, allowUnconfirmed: true }),
    ).resolves.toMatchObject({ confirmed: true });
  });

  it("still fails a refused write when unconfirmed reads are allowed", async () => {
    const kv = fakeKv({}, { failWrite: true });
    await expect(
      setPointer(kv.target, "a.workers.dev", r2, { ...context, allowUnconfirmed: true }),
    ).rejects.toThrow(/HTTP 403/);
  });

  it("fails loudly when the write is refused", async () => {
    const kv = fakeKv({}, { failWrite: true });
    await expect(setPointer(kv.target, "a.workers.dev", r2, context)).rejects.toThrow(/HTTP 403/);
  });

  it.each([
    ["a slug that leaves the prefix", { ...r2, slug: "../other" }],
    ["a release with a slash", { ...r2, release: "a/b" }],
  ])("refuses %s and writes nothing", async (_label, route) => {
    const kv = fakeKv();
    await expect(setPointer(kv.target, "a.workers.dev", route, context)).rejects.toThrow(
      /invalid pointer/,
    );
    expect(kv.calls).toEqual([]);
  });

  it.each(["", "A.workers.dev", "a..b", "a/b", "host:x", "-a.dev"])(
    "refuses the hostname %j",
    async (host) => {
      const kv = fakeKv();
      await expect(setPointer(kv.target, host, r2, context)).rejects.toThrow(/hostname/);
    },
  );

  it("treats a corrupt previous pointer as no release, so it can be repaired", async () => {
    expect(releaseOf("not json")).toBeNull();
    expect(releaseOf(JSON.stringify({ slug: "../x", release: "r1", mode: "live" }))).toBeNull();
    const kv = fakeKv({ "host:a.workers.dev": "not json" });
    await expect(setPointer(kv.target, "a.workers.dev", r2, context)).resolves.toBeTruthy();
  });

  it("caps the note so the metadata stays under the KV limit", async () => {
    const kv = fakeKv();
    await setPointer(kv.target, "a.workers.dev", r2, { ...context, note: "x".repeat(5000) });
    const put = kv.calls.find((c) => c.method === "PUT");
    expect(JSON.parse(String(put?.body?.get("metadata"))).note).toHaveLength(200);
  });

  it("writes the site's default locale, so / redirects an Arabic-first site to /ar/", async () => {
    const kv = fakeKv();
    await setPointer(kv.target, "a.workers.dev", { ...r2, defaultLocale: "ar" }, context);
    expect(JSON.parse(kv.store.get("host:a.workers.dev") ?? "{}").defaultLocale).toBe("ar");
  });
});

describe("previous release for the _next/static fallback (P1-12)", () => {
  const stored = (value: object) => JSON.stringify(value);

  it("records the replaced release on a publish or rollback of the same site", async () => {
    const kv = fakeKv({ "host:a.workers.dev": stored({ ...r2, release: "r1", previous: "r0" }) });
    await setPointer(kv.target, "a.workers.dev", r2, context);
    expect(JSON.parse(kv.store.get("host:a.workers.dev") ?? "{}").previous).toBe("r1");
  });

  it("keeps the recorded previous release when the live release is set again", () => {
    const before = stored({ ...r2, previous: "r0" });
    expect(withPrevious(r2, before).previous).toBe("r0");
  });

  it("names no previous release for a new host, another site or a corrupt pointer", () => {
    expect(withPrevious(r2, null).previous).toBeUndefined();
    expect(withPrevious(r2, stored({ ...r2, slug: "other", release: "r1" })).previous).toBe(
      undefined,
    );
    expect(withPrevious(r2, "not json").previous).toBeUndefined();
    expect(withPrevious(r2, stored({ redirect: "www.a.dev" })).previous).toBeUndefined();
  });

  it("ignores a previous release passed in, so only the stored history decides", () => {
    expect(withPrevious({ ...r2, previous: "forged" }, null).previous).toBeUndefined();
  });

  it("refuses to suspend a demo, which would drop its password and expiry (code review)", async () => {
    const demo = stored(r2);
    const kv = fakeKv({ "host:a.workers.dev": demo });
    await expect(
      setPointer(kv.target, "a.workers.dev", { ...r2, mode: "suspended" }, context),
    ).rejects.toThrow("demos are not suspended");
    expect(kv.store.get("host:a.workers.dev")).toBe(demo);
  });

  it("writes a suspended pointer that keeps the release", async () => {
    const kv = fakeKv({ "host:a.workers.dev": stored({ ...r2, mode: "live" }) });
    await setPointer(kv.target, "a.workers.dev", { ...r2, mode: "suspended" }, context);
    expect(JSON.parse(kv.store.get("host:a.workers.dev") ?? "{}")).toMatchObject({
      mode: "suspended",
      release: r2.release,
    });
  });
});

describe("pointer CLI", () => {
  const script = fileURLToPath(new URL("./pointer.ts", import.meta.url));
  const run = (args: string[]) =>
    spawnSync(process.execPath, [script, ...args], {
      encoding: "utf8",
      env: {
        ...process.env,
        CLOUDFLARE_API_TOKEN: "x",
        CLOUDFLARE_ACCOUNT_ID: "x",
        KV_NAMESPACE_ID: "x",
      },
    });

  // The invalid hostname stops the run before any network call, after the arguments are parsed.
  it("accepts a note that starts with a dash when passed as --note=<text>", () => {
    const result = run([
      "set",
      "--host",
      "bad/host",
      "--slug",
      "a",
      "--release",
      "r1",
      "--mode",
      "demo",
      "--note=- quick fix",
    ]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Not a valid hostname");
  });

  it("refuses an unknown default locale before writing anything", () => {
    const result = run([
      "set",
      "--host",
      "a.workers.dev",
      "--slug",
      "a",
      "--release",
      "r1",
      "--mode",
      "demo",
      "--default-locale",
      "fr",
    ]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("--default-locale must be valid");
  });
});

describe("demo and redirect pointers (P0-04)", () => {
  it("writes a demo's expiry as an ISO date and its password hash, and reads them back", async () => {
    const kv = fakeKv();
    const passwordHash = await hashPassword("open sesame", 10_000);
    const route = parseRoute({ ...r2, expiresAt: "2026-10-15T00:00:00Z", passwordHash });
    if (!route) throw new Error("fixture is not a valid route");
    const result = await setPointer(kv.target, "bright.a-hillah.com", route, context);
    const stored = JSON.parse(kv.store.get("host:bright.a-hillah.com") ?? "{}");
    expect(stored.expiresAt).toBe("2026-10-15T00:00:00.000Z");
    expect(stored.passwordHash).toBe(passwordHash);
    expect(result.next.demo?.expiresAt).toBe(Date.UTC(2026, 9, 15));
  });

  it("writes a redirect pointer and refuses one that points at itself", async () => {
    // The canonical host must already serve a site (see the loop test below).
    const kv = fakeKv({ "host:www.example.ae": JSON.stringify(r2) });
    await setRedirect(kv.target, "example.ae", "www.example.ae", context);
    expect(kv.store.get("host:example.ae")).toBe('{"redirect":"www.example.ae"}');
    await expect(setRedirect(kv.target, "example.ae", "example.ae", context)).rejects.toThrow(
      "cannot redirect to itself",
    );
    await expect(setRedirect(kv.target, "example.ae", "WWW.example.ae", context)).rejects.toThrow(
      "Not a valid hostname",
    );
  });

  it("never prints a password hash", () => {
    const stored = JSON.stringify({ slug: "a", passwordHash: "pbkdf2$100000$c2FsdA$aGFzaA" });
    expect(redactPointer(stored)).toBe('{"slug":"a","passwordHash":"set"}');
    expect(redactPointer('{"slug":"a"}')).toBe('{"slug":"a"}');
    expect(redactPointer(null)).toBeNull();
  });

  it("CLI: refuses a demo password that is missing or too short, before writing anything", () => {
    const script = fileURLToPath(new URL("./pointer.ts", import.meta.url));
    const args = [
      "set",
      "--host",
      "a.workers.dev",
      "--slug",
      "a",
      "--release",
      "r1",
      "--mode",
      "demo",
      "--password-from-env",
    ];
    for (const password of [undefined, "short"]) {
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        CLOUDFLARE_API_TOKEN: "x",
        CLOUDFLARE_ACCOUNT_ID: "x",
        KV_NAMESPACE_ID: "x",
      };
      delete env["DEMO_PASSWORD"];
      if (password !== undefined) env["DEMO_PASSWORD"] = password;
      const result = spawnSync(process.execPath, [script, ...args], { encoding: "utf8", env });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("DEMO_PASSWORD must be set");
    }
  });
});

describe("review fixes (P0-04)", () => {
  const gated = async () => {
    const passwordHash = await hashPassword("open sesame", 10_000);
    return JSON.stringify({ ...r2, expiresAt: "2026-10-15T00:00:00.000Z", passwordHash });
  };

  it("keeps a demo's password and expiry when a new release is published without them", async () => {
    const before = await gated();
    const kv = fakeKv({ "host:bright.a-hillah.com": before });
    await setPointer(kv.target, "bright.a-hillah.com", { ...r2, release: "r9" }, context);
    const stored = JSON.parse(kv.store.get("host:bright.a-hillah.com") ?? "{}");
    expect(stored.release).toBe("r9");
    expect(stored.passwordHash).toBe(JSON.parse(before).passwordHash);
    expect(stored.expiresAt).toBe("2026-10-15T00:00:00.000Z");
  });

  it("replaces only the demo setting that is given, and drops both only when asked", async () => {
    const before = await gated();
    const kv = fakeKv({ "host:bright.a-hillah.com": before });
    const later = parseRoute({ ...r2, expiresAt: "2026-11-01T00:00:00Z" });
    if (!later) throw new Error("fixture is not a valid route");
    await setPointer(kv.target, "bright.a-hillah.com", later, context);
    let stored = JSON.parse(kv.store.get("host:bright.a-hillah.com") ?? "{}");
    expect(stored.expiresAt).toBe("2026-11-01T00:00:00.000Z");
    expect(stored.passwordHash).toBe(JSON.parse(before).passwordHash);

    await setPointer(kv.target, "bright.a-hillah.com", r2, { ...context, dropGate: true });
    stored = JSON.parse(kv.store.get("host:bright.a-hillah.com") ?? "{}");
    expect(stored.passwordHash).toBeUndefined();
    expect(stored.expiresAt).toBeUndefined();
  });

  it("drops the demo gate when the host goes live (a live site has none)", async () => {
    const kv = fakeKv({ "host:bright.a-hillah.com": await gated() });
    await setPointer(kv.target, "bright.a-hillah.com", { ...r2, mode: "live" }, context);
    expect(
      JSON.parse(kv.store.get("host:bright.a-hillah.com") ?? "{}").passwordHash,
    ).toBeUndefined();
  });

  it("never puts a password hash in an error message", async () => {
    const kv = fakeKv({}, { lag: 99 });
    const route = parseRoute(JSON.parse(await gated()));
    if (!route) throw new Error("fixture is not a valid route");
    const error = await setPointer(kv.target, "bright.a-hillah.com", route, context).catch(
      (e: unknown) => e,
    );
    expect(String(error)).toContain("read-back differs");
    expect(String(error)).not.toContain("pbkdf2$");
  });

  it("refuses a redirect to a host that is missing or is itself a redirect (no loops)", async () => {
    const kv = fakeKv({ "host:www.example.ae": '{"redirect":"example.ae"}' });
    await expect(setRedirect(kv.target, "example.ae", "www.example.ae", context)).rejects.toThrow(
      "must already serve a site",
    );
    await expect(
      setRedirect(kv.target, "example.ae", "nothing.example.ae", context),
    ).rejects.toThrow("must already serve a site");
    expect(kv.store.has("host:example.ae")).toBe(false);
  });

  it("CLI: refuses an expiry in the past or without a time zone, before writing anything", () => {
    const script = fileURLToPath(new URL("./pointer.ts", import.meta.url));
    const base = [
      "set",
      "--host",
      "a.workers.dev",
      "--slug",
      "a",
      "--release",
      "r1",
      "--mode",
      "demo",
    ];
    const env = {
      ...process.env,
      CLOUDFLARE_API_TOKEN: "x",
      CLOUDFLARE_ACCOUNT_ID: "x",
      KV_NAMESPACE_ID: "x",
    };
    const past = spawnSync(
      process.execPath,
      [script, ...base, "--expires-at", "2020-01-01T00:00:00Z"],
      { encoding: "utf8", env },
    );
    expect(past.stderr).toContain("must be in the future");
    const noZone = spawnSync(process.execPath, [script, ...base, "--expires-at", "2999-01-01"], {
      encoding: "utf8",
      env,
    });
    expect(noZone.status).toBe(1);
    expect(noZone.stderr).toContain("--expires-at (an ISO date)");
  });
});

describe("KV expiration of demo pointers (P1-11)", () => {
  const expiresAt = Date.parse("2026-10-25T20:00:00Z");

  it("sends an expiration 30 days after a demo's expiry, in epoch seconds", async () => {
    const { target, calls } = fakeKv();
    await setPointer(target, "demo.a-hillah.com", { ...r2, demo: { expiresAt } }, context);
    const put = calls.find((call) => call.method === "PUT");
    expect(new URL(put?.url ?? "").searchParams.get("expiration")).toBe(
      String(Math.floor((expiresAt + DEMO_KV_GRACE_MS) / 1000)),
    );
  });

  it("keeps the expiration of a kept gate when a new release is switched in", async () => {
    const { target, calls } = fakeKv({
      "host:demo.a-hillah.com": JSON.stringify({
        ...r2,
        expiresAt: new Date(expiresAt).toISOString(),
      }),
    });
    await setPointer(target, "demo.a-hillah.com", { ...r2, release: "next-1" }, context);
    const put = calls.find((call) => call.method === "PUT");
    expect(new URL(put?.url ?? "").searchParams.get("expiration")).toBe(
      String(Math.floor((expiresAt + DEMO_KV_GRACE_MS) / 1000)),
    );
  });

  it("never expires a live pointer or a demo without an expiry", () => {
    expect(kvExpiration({ ...r2, mode: "live" })).toBeUndefined();
    expect(kvExpiration(r2)).toBeUndefined();
  });
});

describe("dry run", () => {
  it("writes nothing, logs the redacted value and reads it back", async () => {
    const lines: string[] = [];
    const target = dryRunKv((line) => lines.push(line));
    const result = await setPointer(target, "demo.a-hillah.com", r2, context);
    expect(result.confirmed).toBe(true);
    expect(JSON.parse(lines[0] ?? "{}")).toMatchObject({
      dryRun: true,
      kv: "put",
      key: "host:demo.a-hillah.com",
      value: { slug: "sample", mode: "demo" },
    });
  });

  it("runs from the command line without any credentials", () => {
    const script = fileURLToPath(new URL("./pointer.ts", import.meta.url));
    const result = spawnSync(
      process.execPath,
      [
        script,
        "set",
        "--dry-run",
        "--host",
        "live-sample.a-hillah.com",
        "--slug",
        "sample",
        "--release",
        "r1",
        "--mode",
        "live",
        "--default-locale",
        "ar",
      ],
      { encoding: "utf8", env: { PATH: process.env.PATH ?? "" } },
    );
    expect(result.status).toBe(0);
    expect(result.stderr).toContain('"dryRun":true');
    expect(JSON.parse(result.stdout)).toMatchObject({
      next: { mode: "live", defaultLocale: "ar" },
    });
  });
});

describe("another site's hostname (security review M1)", () => {
  const other = JSON.stringify({ ...r2, slug: "other-site", expiresAt: "2026-12-01T00:00:00Z" });

  it("never switches a hostname that serves another site, unless --take-over", async () => {
    const { target, store } = fakeKv({ "host:www.other.ae": other });
    await expect(
      setPointer(target, "www.other.ae", { ...r2, mode: "live" }, context),
    ).rejects.toThrow("www.other.ae serves site other-site; refusing to switch it to sample");
    expect(store.get("host:www.other.ae")).toBe(other);
    const taken = await setPointer(target, "www.other.ae", r2, { ...context, takeOver: true });
    // The other site's demo gate is not carried over to this site.
    expect(taken.next.demo).toBeUndefined();
  });

  it("redirects only to a host that serves the same site, and never takes another site's host", async () => {
    const { target } = fakeKv({
      "host:www.palm.ae": JSON.stringify({ ...r2, mode: "live" }),
      "host:www.other.ae": other,
      "host:palm.ae": other,
    });
    await expect(
      setRedirect(target, "palm.ae", "www.other.ae", { ...context, slug: "sample" }),
    ).rejects.toThrow("www.other.ae does not serve site sample");
    await expect(
      setRedirect(target, "palm.ae", "www.palm.ae", { ...context, slug: "sample" }),
    ).rejects.toThrow("palm.ae serves site other-site");
  });

  it("reads which site a stored pointer serves", () => {
    expect(siteSlugOf(other)).toBe("other-site");
    expect(siteSlugOf(JSON.stringify({ redirect: "www.palm.ae" }))).toBeNull();
    expect(siteSlugOf("not json")).toBeNull();
    expect(siteSlugOf(null)).toBeNull();
  });
});
