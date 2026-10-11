import { describe, expect, it } from "vitest";
import { checkDomains } from "./domains-check.ts";

/** Cloudflare API stand-in: Workers Custom Domains and SaaS custom hostnames. */
function api(domains: { hostname: string; service: string }[], hostnames: object[]) {
  return {
    token: "t",
    fetch: async (url: string) => {
      const path = new URL(url).pathname;
      const result = path.endsWith("/workers/domains") ? domains : hostnames;
      return new Response(JSON.stringify({ success: true, result }));
    },
  };
}

describe("checkDomains", () => {
  it("accepts the router's Custom Domains and active custom hostnames", async () => {
    const statuses = await checkDomains({
      api: api(
        [{ hostname: "www.palm.ae", service: "alahillah-router" }],
        [{ id: "1", hostname: "www.other.ae", status: "active", ssl: { status: "active" } }],
      ),
      hosts: ["www.palm.ae", "www.other.ae"],
      accountId: "acc",
      routerService: "alahillah-router",
      saas: { zoneId: "zone", cnameTarget: "sites.alahillah.com" },
    });
    expect(statuses.map((s) => [s.host, s.ok])).toEqual([
      ["www.palm.ae", true],
      ["www.other.ae", true],
    ]);
  });

  it("stops on another Worker's domain, a pending hostname (with the records to add) or nothing at all", async () => {
    const statuses = await checkDomains({
      api: api(
        [{ hostname: "www.palm.ae", service: "alahillah-api" }],
        [
          {
            id: "2",
            hostname: "www.pending.ae",
            status: "pending",
            ssl: { status: "pending_validation" },
            ownership_verification: {
              type: "txt",
              name: "_cf-custom-hostname.www.pending.ae",
              value: "abc",
            },
          },
        ],
      ),
      hosts: ["www.palm.ae", "www.pending.ae"],
      accountId: "acc",
      routerService: "alahillah-router",
      saas: { zoneId: "zone", cnameTarget: "sites.alahillah.com" },
    });
    expect(statuses.every((s) => !s.ok)).toBe(true);
    expect(statuses[0]?.how).toBe("Custom Domain of alahillah-api");
    expect(statuses[1]?.records).toContainEqual(
      expect.objectContaining({ type: "CNAME", value: "sites.alahillah.com" }),
    );

    const none = await checkDomains({
      api: api([], []),
      hosts: ["www.palm.ae"],
      accountId: "acc",
      routerService: "alahillah-router",
      saas: null,
    });
    expect(none[0]).toMatchObject({
      ok: false,
      how: "not set up (no Custom Domain; path B not configured)",
    });
  });
});
