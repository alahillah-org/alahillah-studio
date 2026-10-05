// Origin → site (plan §20.1 step 1): which origins are acceptable, demo hosts by slug, and the
// one-minute cache that keeps a flood of made-up origins away from the database.
import { describe, expect, it } from "vitest";
import { createSiteLookup, type FormSite } from "../src/sites";
import { fakeDatabase, SITE_A, SITE_B } from "./support";

function lookup(
  options: { demoHostSuffix?: string | null; allowHttp?: boolean; allTests?: boolean } = {},
) {
  const database = fakeDatabase();
  let now = 1_000_000;
  const cache = new Map<string, { site: FormSite | null; expires: number }>();
  const sites = createSiteLookup({
    rpc: database.rpc,
    demoHostSuffix: options.demoHostSuffix === undefined ? "demo.test" : options.demoHostSuffix,
    allowHttp: options.allowHttp ?? false,
    allTests: options.allTests ?? false,
    now: () => now,
    cache,
  });
  return { sites, database, cache, advance: (ms: number) => (now += ms) };
}

describe("hostnameOf", () => {
  const { sites } = lookup();

  it.each([
    ["https://www.company-a.example", "www.company-a.example"],
    ["https://company-b.demo.test", "company-b.demo.test"],
  ])("accepts %s", (origin, hostname) => {
    expect(sites.hostnameOf(origin)).toBe(hostname);
  });

  it.each([
    ["a missing Origin", undefined],
    ["an empty Origin", ""],
    ["the opaque origin", "null"],
    ["plain http", "http://www.company-a.example"],
    ["a port", "https://www.company-a.example:444"],
    ["a path", "https://www.company-a.example/x"],
    ["a trailing slash", "https://www.company-a.example/"],
    ["credentials", "https://user@www.company-a.example"],
    ["a single label", "https://localhost"],
    ["an IP address", "https://203.0.113.7"],
    // Browsers serialise an origin in lower case; anything else wasn't sent by a page.
    ["an origin that isn't in canonical form", "https://WWW.Company-A.example"],
    ["not a URL", "www.company-a.example"],
    ["another scheme", "file:///etc/passwd"],
    [
      "a hostname longer than 253 characters",
      `https://${"a".repeat(63)}.${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(63)}.com`,
    ],
  ])("refuses %s", (_label, origin) => {
    expect(sites.hostnameOf(origin)).toBeNull();
  });

  it("accepts http and a port only on a laptop", () => {
    const local = lookup({ demoHostSuffix: "localhost", allowHttp: true }).sites;
    expect(local.hostnameOf("http://company-b.localhost:3000")).toBe("company-b.localhost");
  });
});

describe("find", () => {
  it("finds a production site by its registered hostname", async () => {
    const { sites, database } = lookup();
    await expect(sites.find("www.company-a.example")).resolves.toMatchObject({
      siteId: SITE_A,
      slug: "company-a",
      hostname: "www.company-a.example",
      turnstileGroup: "prod_01",
      isTest: false,
    });
    expect(database.calls).toEqual([
      { fn: "form_site", args: { p_hostname: "www.company-a.example" } },
    ]);
  });

  it("finds a demo host's site by slug: always a test, always the preview widget", async () => {
    const { sites, database } = lookup();
    await expect(sites.find("company-b.demo.test")).resolves.toMatchObject({
      siteId: SITE_B,
      isTest: true,
      turnstileGroup: "preview",
    });
    expect(database.calls).toEqual([{ fn: "form_site", args: { p_slug: "company-b" } }]);
  });

  it("makes every site a test on a deployment that isn't production", async () => {
    const { sites } = lookup({ allTests: true });
    await expect(sites.find("www.company-a.example")).resolves.toMatchObject({
      siteId: SITE_A,
      isTest: true,
    });
  });

  it("has no demo hosts in production: the preview domain is just an unknown hostname", async () => {
    const { sites, database } = lookup({ demoHostSuffix: null });
    await expect(sites.find("company-b.demo.test")).resolves.toBeNull();
    expect(database.calls).toEqual([
      { fn: "form_site", args: { p_hostname: "company-b.demo.test" } },
    ]);
  });

  it("caches answers, found or not, for a minute", async () => {
    const { sites, database, advance } = lookup();
    await sites.find("www.company-a.example");
    await sites.find("www.company-a.example");
    await sites.find("unknown.example");
    await sites.find("unknown.example");
    expect(database.calls).toHaveLength(2);
    advance(60_001);
    await sites.find("www.company-a.example");
    expect(database.calls).toHaveLength(3);
  });

  it("keeps at most 1000 hostnames, dropping the oldest", async () => {
    const { sites, cache } = lookup();
    for (let i = 0; i < 1005; i++) await sites.find(`host-${i}.example`);
    expect(cache.size).toBe(1000);
    expect(cache.has("host-0.example")).toBe(false);
    expect(cache.has("host-1004.example")).toBe(true);
  });

  it("doesn't cache a failed lookup", async () => {
    const failing = fakeDatabase({ lookupError: new TypeError("fetch failed") });
    const cache = new Map<string, { site: FormSite | null; expires: number }>();
    const sites = createSiteLookup({
      rpc: failing.rpc,
      demoHostSuffix: null,
      allowHttp: false,
      allTests: false,
      now: () => 0,
      cache,
    });
    await expect(sites.find("www.company-a.example")).rejects.toThrow("fetch failed");
    expect(cache.size).toBe(0);
  });
});
