// wrangler.jsonc as wrangler itself reads it (inheritance included): the schedules match the code,
// no secret is a var, production never accepts demo hosts or test mode, and no invocation log
// (it would keep request URLs and IPs).
import { fileURLToPath } from "node:url";
import { unstable_readConfig } from "wrangler";
import { describe, expect, it } from "vitest";
import { CRONS } from "../src/scheduled";

const path = fileURLToPath(new URL("../wrangler.jsonc", import.meta.url));
const production = unstable_readConfig({ config: path }, { hideWarnings: true });
const dev = unstable_readConfig({ config: path, env: "dev" }, { hideWarnings: true });

describe.each([
  ["production", production],
  ["dev", dev],
])("the %s deployment", (_name, config) => {
  it("runs exactly the schedules the code handles", () => {
    expect(config.triggers.crons).toEqual(Object.values(CRONS));
  });

  it("has both rate limiters", () => {
    expect(config.ratelimits.map((limit: { name: string }) => limit.name).sort()).toEqual([
      "FORMS_IP_LIMIT",
      "FORMS_SITE_LIMIT",
    ]);
  });

  it("logs only what the code prints: no invocation log, no traces", () => {
    expect(config.observability).toMatchObject({
      enabled: true,
      logs: { enabled: true, invocation_logs: false },
      traces: { enabled: false },
    });
  });

  it("keeps secrets out of vars, and Turnstile test mode off", () => {
    const names = Object.keys(config.vars);
    for (const secret of [
      "SUPABASE_SECRET_KEY",
      "GITHUB_APP_PRIVATE_KEY",
      "RESEND_API_KEY",
      "RESEND_WEBHOOK_SECRET",
    ]) {
      expect(names).not.toContain(secret);
    }
    expect(names.filter((name) => name.startsWith("TURNSTILE_SECRET"))).toEqual([]);
    expect(config.vars.TURNSTILE_TEST_MODE).toBe("false");
  });
});

describe("one codebase, two accounts (ADR-0012)", () => {
  it("production: its own account and api.alahillah.com only, no demo hosts", () => {
    expect(production.name).toBe("alahillah-api");
    expect(production.account_id).toBe("232eb72ed717d760071d1f57981e3ebd");
    expect(production.workers_dev).toBe(false);
    expect(production.routes).toEqual([{ pattern: "api.alahillah.com", custom_domain: true }]);
    expect(production.vars).toMatchObject({
      API_ENV: "production",
      SUPABASE_URL: "https://ulzacfzmhlvfbuttirsu.supabase.co",
      DEMO_HOST_SUFFIX: "",
    });
  });

  it("dev: the development account on workers.dev, demo hosts on the preview domain", () => {
    expect(dev.name).toBe("alahillah-api-dev");
    expect(dev.account_id).toBe("488b79677e487128ef355c3e54b2faed");
    expect(dev.workers_dev).toBe(true);
    // Routes are inherited: without this, dev would claim production's Custom Domain.
    expect(dev.routes).toEqual([]);
    expect(dev.vars).toMatchObject({
      API_ENV: "development",
      SUPABASE_URL: "https://mrsjqgslrndoyxflrnkq.supabase.co",
      DEMO_HOST_SUFFIX: "a-hillah.com",
    });
  });
});
