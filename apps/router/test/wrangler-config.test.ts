// wrangler.jsonc as wrangler itself reads it: both deployments limit demo unlocks, log only what
// the code prints, and give the CSP the api Worker their releases' forms actually post to.
import { fileURLToPath } from "node:url";
import { unstable_readConfig } from "wrangler";
import { describe, expect, it } from "vitest";
import { TARGETS } from "../../../scripts/release/targets.ts";
import { formsApiOrigin } from "../src/headers";

const path = fileURLToPath(new URL("../wrangler.jsonc", import.meta.url));
const production = unstable_readConfig({ config: path }, { hideWarnings: true });
const dev = unstable_readConfig({ config: path, env: "dev" }, { hideWarnings: true });

describe.each([
  ["production", production, TARGETS.production.formsApiUrl],
  ["dev", dev, TARGETS.dev.formsApiUrl],
])("the %s deployment", (_name, config, releaseFormsApi) => {
  it("limits demo unlocks per client and per demo host, in namespaces of their own", () => {
    expect(config.ratelimits).toEqual([
      { name: "UNLOCK_LIMIT", namespace_id: "1003", simple: { limit: 5, period: 60 } },
      { name: "UNLOCK_HOST_LIMIT", namespace_id: "1004", simple: { limit: 30, period: 60 } },
    ]);
  });

  it("logs only what the code prints, and reports 5xx answers to Workers Issues", () => {
    expect(config.observability).toMatchObject({
      enabled: true,
      redact_query_string: true,
      logs: { enabled: true, invocation_logs: false },
      traces: { enabled: false },
      issues: { enabled: true },
    });
  });

  it("allows exactly the forms API its releases are built with (CSP connect-src)", () => {
    const value = (config.vars as Record<string, unknown>)["FORMS_API_ORIGIN"];
    expect(typeof value === "string" ? formsApiOrigin(value) : null).toBe(releaseFormsApi);
  });

  it("lists no customer hostname: wrangler deploy would own (and replace) it", () => {
    for (const route of config.routes ?? []) {
      const pattern = typeof route === "string" ? route : route.pattern;
      // The SaaS fallback-origin route on the preview zone (ADR-0020), never a customer host.
      expect(pattern).toBe("*/*");
      expect(typeof route === "object" && "custom_domain" in route).toBe(false);
    }
  });
});

it("forces noindex on the dev deployment except on its listed own domains (ADR-0020)", () => {
  const vars = dev.vars as Record<string, unknown>;
  expect(vars["FORCE_NOINDEX"]).toBe("true");
  expect(vars["SERVED_FROM_DEV_HOSTS"]).toBe("www.alahillah.com");
  expect((production.vars as Record<string, unknown>)["FORCE_NOINDEX"]).toBeUndefined();
});

it("routes only the dev deployment, and only on the preview zone (ADR-0020)", () => {
  expect(production.routes ?? []).toEqual([]);
  expect(dev.routes).toEqual([{ pattern: "*/*", zone_id: "e95945e81fcd66e5e5060fd5828598d0" }]);
});
