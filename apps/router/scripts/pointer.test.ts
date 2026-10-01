import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { getPointer, releaseOf, setPointer, valueUrl, type KvTarget } from "./pointer.ts";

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
      const key = decodeURIComponent(url.split("/values/")[1] ?? "");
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
      JSON.stringify({ slug: "sample", release: r2.release, mode: "demo", defaultLocale: "en" }),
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

  it("fails when the value never reads back", async () => {
    const kv = fakeKv({}, { lag: 99 });
    await expect(setPointer(kv.target, "a.workers.dev", r2, context)).rejects.toThrow(
      /read-back differs/,
    );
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
