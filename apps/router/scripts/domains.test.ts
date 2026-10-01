import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  createHostname,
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
  it("creates a hostname with a DV certificate, then reads it back for the validation records", async () => {
    const { api, calls } = fakeApi({
      "POST /client/v4/zones/z1/custom_hostnames": () =>
        ok({ id: "ch1", hostname: "www.customer.ae", status: "pending" }),
      "GET /client/v4/zones/z1/custom_hostnames/ch1": () => ok(pending),
    });
    const result = await createHostname(api, "z1", "www.customer.ae", "txt");
    expect(result).toEqual(pending);
    expect(calls[0]?.body).toEqual({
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
      await expect(createHostname(api, "z1", bad, "txt")).rejects.toThrow("Not a valid hostname");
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
    const error = await createHostname(api, "z1", "www.customer.ae", "txt").catch(
      (e: unknown) => e,
    );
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
