import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  applyWrites,
  main,
  planAddPathA,
  planAddPathB,
  planRemovePathA,
  planRemovePathB,
  customerRecords,
  findHostname,
  listHostnames,
  summarize,
  type Api,
  type CustomHostname,
} from "./domains.ts";

type Call = { url: string; method: string; body: unknown; auth: string | null };

const pending: CustomHostname = {
  id: "ch1",
  hostname: "www.customer.ae",
  status: "pending",
  ssl: {
    status: "pending_validation",
    method: "txt",
    validation_records: [{ txt_name: "_acme-challenge.www.customer.ae", txt_value: "dcv-token" }],
  },
  ownership_verification: {
    type: "txt",
    name: "_cf-custom-hostname.www.customer.ae",
    value: "uuid",
  },
};

/** Stand-in for the Cloudflare API: answers from `routes` by method + path prefix. */
function fakeApi(routes: Record<string, (url: URL) => { status?: number; body: unknown }>) {
  const calls: Call[] = [];
  const api: Api = {
    token: "secret-token",
    fetch: async (input, init) => {
      const url = new URL(input);
      const method = init?.method ?? "GET";
      calls.push({
        url: input,
        method,
        body: typeof init?.body === "string" ? JSON.parse(init.body) : null,
        auth: new Headers(init?.headers).get("Authorization"),
      });
      const route = Object.keys(routes)
        .filter((k) => `${method} ${url.pathname}`.startsWith(k))
        .sort((a, b) => b.length - a.length)[0];
      if (!route) return new Response("{}", { status: 500 });
      const answer = routes[route]?.(url) ?? { body: {} };
      return new Response(JSON.stringify(answer.body), { status: answer.status ?? 200 });
    },
  };
  return { api, calls };
}

const ok = (result: unknown, extra = {}) => ({ body: { success: true, result, ...extra } });

describe("custom hostnames (path B)", () => {
  it("creates a hostname with a DV certificate (minimum TLS 1.2)", async () => {
    const { api, calls } = fakeApi({
      "GET /client/v4/zones/z1/custom_hostnames": () => ok([]),
      "POST /client/v4/zones/z1/custom_hostnames": () =>
        ok({ id: "ch1", hostname: "www.customer.ae", status: "pending" }),
    });
    await applyWrites(api, await planAddPathB(api, "z1", "www.customer.ae", "txt"));
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({
      hostname: "www.customer.ae",
      ssl: { method: "txt", type: "dv", settings: { min_tls_version: "1.2" } },
    });
    expect(calls.every((c) => c.auth === "Bearer secret-token")).toBe(true);
  });

  it("refuses an invalid hostname before calling the API", async () => {
    const { api, calls } = fakeApi({});
    for (const bad of [
      "https://www.customer.ae",
      "WWW.customer.ae",
      "customer",
      "www.customer.ae/",
    ]) {
      await expect(planAddPathB(api, "z1", bad, "txt")).rejects.toThrow("Not a valid hostname");
    }
    expect(calls).toHaveLength(0);
  });

  it("reports Cloudflare's error codes, never the token", async () => {
    const { api } = fakeApi({
      "POST /client/v4/zones/z1/custom_hostnames": () => ({
        status: 409,
        body: {
          success: false,
          errors: [{ code: 1406, message: "Duplicate custom hostname found." }],
        },
      }),
    });
    const write = {
      method: "POST" as const,
      path: "/zones/z1/custom_hostnames",
      body: { hostname: "www.customer.ae" },
      what: "create",
    };
    const error = await applyWrites(api, [write]).catch((e: unknown) => e);
    expect(String(error)).toContain("1406 Duplicate custom hostname found.");
    expect(String(error)).not.toContain("secret-token");
  });

  it("finds a hostname by its exact name only", async () => {
    const { api, calls } = fakeApi({
      "GET /client/v4/zones/z1/custom_hostnames": () =>
        ok([{ ...pending, hostname: "shop.www.customer.ae" }, pending]),
    });
    expect((await findHostname(api, "z1", "www.customer.ae"))?.id).toBe("ch1");
    expect(new URL(calls[0]?.url ?? "").searchParams.get("hostname")).toBe("www.customer.ae");
    expect(await findHostname(api, "z1", "other.customer.ae")).toBeNull();
  });

  it("reads every page of a long list", async () => {
    const { api, calls } = fakeApi({
      "GET /client/v4/zones/z1/custom_hostnames": (url) => {
        const page = Number(url.searchParams.get("page"));
        return ok([{ ...pending, id: `ch${page}` }], { result_info: { page, total_pages: 3 } });
      },
    });
    expect((await listHostnames(api, "z1")).map((h) => h.id)).toEqual(["ch1", "ch2", "ch3"]);
    expect(calls).toHaveLength(3);
  });
});

describe("what the customer must add", () => {
  it("lists the www CNAME, the ownership TXT and the certificate TXT", () => {
    expect(customerRecords(pending, "sites.a-hillah.com")).toEqual([
      { type: "CNAME", name: "www.customer.ae", value: "sites.a-hillah.com", purpose: "traffic" },
      {
        type: "TXT",
        name: "_cf-custom-hostname.www.customer.ae",
        value: "uuid",
        purpose: "ownership",
      },
      {
        type: "TXT",
        name: "_acme-challenge.www.customer.ae",
        value: "dcv-token",
        purpose: "certificate",
      },
    ]);
  });

  it("asks only for the CNAME once nothing else is pending", () => {
    const active: CustomHostname = { id: "ch1", hostname: "www.customer.ae", status: "active" };
    expect(customerRecords(active, "sites.a-hillah.com")).toHaveLength(1);
  });

  it("is live only when both the hostname and its certificate are active", () => {
    expect(summarize(pending).live).toBe(false);
    expect(summarize({ ...pending, status: "active" }).live).toBe(false);
    expect(
      summarize({ ...pending, status: "active", ssl: { ...pending.ssl, status: "active" } }).live,
    ).toBe(true);
    expect(
      summarize({
        ...pending,
        verification_errors: ["custom hostname does not CNAME to this zone."],
      }).problems,
    ).toEqual(["custom hostname does not CNAME to this zone."]);
  });
});

describe("domains CLI", () => {
  const script = fileURLToPath(new URL("./domains.ts", import.meta.url));

  it("refuses to run without a token and never echoes one", () => {
    const env: NodeJS.ProcessEnv = { ...process.env };
    delete env["CLOUDFLARE_API_TOKEN"];
    const result = spawnSync(process.execPath, [script, "list"], { encoding: "utf8", env });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("CLOUDFLARE_API_TOKEN is not set");
  });

  it("rejects an unknown validation method before any network call", () => {
    const result = spawnSync(
      process.execPath,
      [script, "create", "--hostname", "www.customer.ae", "--validation", "email"],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          CLOUDFLARE_API_TOKEN: "t",
          SAAS_ZONE_ID: "z",
          SAAS_CNAME_TARGET: "s",
        },
      },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("--validation must be txt or http");
    expect(result.stderr + result.stdout).not.toContain("Bearer");
  });
});

describe("path A: Workers Custom Domains (P1-12)", () => {
  const zone = ok([{ id: "zA", name: "customer.ae", status: "active" }]);

  it("plans the apex and www on the router, with the zone's id", async () => {
    const { api, calls } = fakeApi({
      "GET /client/v4/zones": () => zone,
      "GET /client/v4/accounts/acc/workers/domains": () => ok([]),
    });
    const writes = await planAddPathA(api, "acc", "customer.ae", "alahillah-router");
    expect(writes.map((w) => [w.method, w.path, w.body])).toEqual([
      [
        "PUT",
        "/accounts/acc/workers/domains",
        { hostname: "customer.ae", service: "alahillah-router", zone_id: "zA" },
      ],
      [
        "PUT",
        "/accounts/acc/workers/domains",
        { hostname: "www.customer.ae", service: "alahillah-router", zone_id: "zA" },
      ],
    ]);
    // Planning only reads.
    expect(calls.every((c) => c.method === "GET")).toBe(true);
    expect(new URL(calls[0]?.url ?? "").searchParams.get("name")).toBe("customer.ae");
  });

  it("skips a hostname already on the router and refuses one on another Worker", async () => {
    const attached = (service: string) =>
      fakeApi({
        "GET /client/v4/zones": () => zone,
        "GET /client/v4/accounts/acc/workers/domains": () =>
          ok([{ id: "d1", hostname: "customer.ae", service }]),
      }).api;
    const writes = await planAddPathA(
      attached("alahillah-router"),
      "acc",
      "customer.ae",
      "alahillah-router",
    );
    expect(writes.map((w) => w.what)).toEqual(["attach www.customer.ae to alahillah-router"]);
    await expect(
      planAddPathA(attached("someone-else"), "acc", "customer.ae", "alahillah-router"),
    ).rejects.toThrow("already serves Worker someone-else");
  });

  it("refuses a zone that is not in the account or not active yet", async () => {
    const missing = fakeApi({ "GET /client/v4/zones": () => ok([]) }).api;
    await expect(planAddPathA(missing, "acc", "customer.ae", "r")).rejects.toThrow(
      "not in this account",
    );
    const pending = fakeApi({
      "GET /client/v4/zones": () => ok([{ id: "zA", name: "customer.ae", status: "pending" }]),
    }).api;
    await expect(planAddPathA(pending, "acc", "customer.ae", "r")).rejects.toThrow("is pending");
  });

  it("removes only a hostname attached to the router", async () => {
    const { api } = fakeApi({
      "GET /client/v4/accounts/acc/workers/domains": () =>
        ok([
          { id: "d1", hostname: "www.customer.ae", service: "alahillah-router" },
          { id: "d2", hostname: "shop.customer.ae", service: "shop-worker" },
        ]),
    });
    expect(
      (await planRemovePathA(api, "acc", "www.customer.ae", "alahillah-router")).map((w) => [
        w.method,
        w.path,
      ]),
    ).toEqual([["DELETE", "/accounts/acc/workers/domains/d1"]]);
    expect(await planRemovePathA(api, "acc", "gone.customer.ae", "alahillah-router")).toEqual([]);
    await expect(
      planRemovePathA(api, "acc", "shop.customer.ae", "alahillah-router"),
    ).rejects.toThrow("not touching it");
  });
});

describe("path B plans and writes (P1-12)", () => {
  it("plans a custom hostname only when it does not exist yet", async () => {
    const none = fakeApi({ "GET /client/v4/zones/z1/custom_hostnames": () => ok([]) });
    expect((await planAddPathB(none.api, "z1", "www.customer.ae", "txt"))[0]?.body).toEqual({
      hostname: "www.customer.ae",
      ssl: { method: "txt", type: "dv", settings: { min_tls_version: "1.2" } },
    });
    const exists = fakeApi({ "GET /client/v4/zones/z1/custom_hostnames": () => ok([pending]) });
    expect(await planAddPathB(exists.api, "z1", "www.customer.ae", "txt")).toEqual([]);
    expect((await planRemovePathB(exists.api, "z1", "www.customer.ae"))[0]?.path).toBe(
      "/zones/z1/custom_hostnames/ch1",
    );
  });

  it("sends planned writes in order with the token", async () => {
    const { api, calls } = fakeApi({
      "DELETE /client/v4/zones/z1/custom_hostnames/ch1": () => ok({ id: "ch1" }),
    });
    await applyWrites(api, [
      { method: "DELETE", path: "/zones/z1/custom_hostnames/ch1", what: "delete" },
    ]);
    expect(calls.map((c) => [c.method, c.auth])).toEqual([["DELETE", "Bearer secret-token"]]);
  });
});

describe("dry run by default (P1-12)", () => {
  const withEnv = async (vars: Record<string, string>, run: () => Promise<void>) => {
    const saved = { ...process.env };
    Object.assign(process.env, vars);
    const lines: string[] = [];
    const spy = vi.spyOn(console, "log").mockImplementation((line: string) => {
      lines.push(line);
    });
    try {
      await run();
    } finally {
      spy.mockRestore();
      process.env = saved;
    }
    return lines.join("\n");
  };
  const vars = { CLOUDFLARE_API_TOKEN: "secret-token", CLOUDFLARE_ACCOUNT_ID: "acc" };
  const routes = {
    "GET /client/v4/zones": () => ok([{ id: "zA", name: "customer.ae", status: "active" }]),
    "GET /client/v4/accounts/acc/workers/domains": () => ok([]),
    "PUT /client/v4/accounts/acc/workers/domains": () => ok({ id: "new" }),
  };

  it("reads and prints the plan without sending a write, and never prints the token", async () => {
    const { api, calls } = fakeApi(routes);
    const out = await withEnv(vars, () =>
      main(["add", "--path", "a", "--zone", "customer.ae"], api.fetch),
    );
    expect(calls.filter((c) => c.method !== "GET")).toEqual([]);
    expect(JSON.parse(out)).toMatchObject({
      dryRun: true,
      writes: [
        "attach customer.ae to alahillah-router",
        "attach www.customer.ae to alahillah-router",
      ],
    });
    expect(out).toContain("Full (strict)");
    expect(out).not.toContain("secret-token");
  });

  it("sends the writes with --apply", async () => {
    const { api, calls } = fakeApi(routes);
    await withEnv(vars, () =>
      main(["add", "--path", "a", "--zone", "customer.ae", "--apply"], api.fetch),
    );
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(2);
  });

  it("refuses an unknown path before reading the token", async () => {
    await expect(main(["add", "--path", "c", "--zone", "customer.ae"])).rejects.toThrow(
      "--path must be a or b",
    );
  });
});
