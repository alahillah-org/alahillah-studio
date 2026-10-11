// The api Worker against the running local Supabase stack (P1-05 acceptance criteria 1 and 4):
// the real app and the real database functions, with only Turnstile, the rate limiters and the
// GitHub dispatch faked (no third-party calls in tests). Usage: pnpm --filter @alahillah/api
// test:db (needs `pnpm db:start`; the db-tests workflow runs it). Creates two throwaway companies
// and sites and removes them at the end. Keys come from `supabase status` and are never printed.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServerRpc, createServerStorage, type Rpc } from "@alahillah/data/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { runCatalogUpdates, type DispatchInputs } from "../src/catalog-updates";
import { CRONS, runScheduled } from "../src/scheduled";
import {
  enquiry,
  fakeLimiter,
  fakeLog,
  fakeSiteverify,
  PREVIEW_SECRET,
  PROD_SECRET,
} from "./support";

const root = fileURLToPath(new URL("../../../", import.meta.url));

function localStack(): { API_URL: string; SECRET_KEY: string } {
  const output = execFileSync(
    "pnpm",
    ["exec", "supabase", "status", "-o", "json", "--agent", "no"],
    {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    },
  );
  const status = JSON.parse(output.slice(output.indexOf("{"))) as Record<
    string,
    string | undefined
  >;
  const { API_URL, SECRET_KEY } = status;
  if (!API_URL || !SECRET_KEY) {
    throw new Error("supabase status has no API_URL or key; is the local stack running?");
  }
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(API_URL)) {
    throw new Error("database tests run against the local stack only");
  }
  return { API_URL, SECRET_KEY };
}

/** SQL as postgres in the local database container. Every interpolated value comes from this file. */
function localSql(query: string): string {
  const config = readFileSync(`${root}supabase/config.toml`, "utf8");
  const projectId = /^project_id = "([^"]+)"/m.exec(config)?.[1];
  if (!projectId) throw new Error("project_id not found in supabase/config.toml");
  return execFileSync(
    "docker",
    [
      "exec",
      `supabase_db_${projectId}`,
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      "-At",
      "-c",
      query,
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  ).trim();
}

const stack = localStack();
const rpc: Rpc = createServerRpc(stack.API_URL, stack.SECRET_KEY, (input, init) =>
  fetch(input, init),
);
const run = randomUUID().slice(0, 8);
const company = { x: randomUUID(), y: randomUUID() };
const site = { x: randomUUID(), y: randomUUID() };
const slug = { x: `api-x-${run}`, y: `api-y-${run}` };
const hostX = `www.api-x-${run}.example.test`;
const ORIGIN_X = `https://${hostX}`;
const ORIGIN_Y = `https://${slug.y}.demo.test`;
const MODULES =
  '{"display": {"enabled": true}, "services": {"enabled": true}, "quotes": {"enabled": true}}';

/** The production Worker, or the dev Worker (demo hosts <slug>.demo.test; every submission a test). */
function app(deployment: "production" | "development" = "production") {
  const siteverify = fakeSiteverify();
  const { lines, log } = fakeLog();
  const ip = fakeLimiter();
  const limit = fakeLimiter();
  return {
    lines,
    siteverify,
    app: createApp({
      log,
      services: () => ({
        ok: true,
        services: {
          config: {
            apiEnv: deployment,
            supabaseUrl: stack.API_URL,
            supabaseSecretKey: stack.SECRET_KEY,
            demoHostSuffix: deployment === "development" ? "demo.test" : null,
            turnstileTestMode: false,
          },
          env: { TURNSTILE_SECRET_PROD_01: PROD_SECRET, TURNSTILE_SECRET_PREVIEW: PREVIEW_SECRET },
          rpc,
          limiters: { ip: ip.limiter, site: limit.limiter },
          fetch: siteverify.fetch,
          now: () => Date.now(),
        },
      }),
    }),
  };
}

function submit(
  target: ReturnType<typeof app>["app"],
  type: "enquiry" | "quote",
  origin: string,
  overrides: Record<string, unknown> = {},
) {
  return target.request(`/v1/forms/${type}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
      "CF-Connecting-IP": "203.0.113.9",
    },
    body: JSON.stringify(
      enquiry({
        turnstile_token: `pass:${new URL(origin).hostname}:${type}`,
        ...overrides,
      }),
    ),
  });
}

/** The company's requests as (number, is_test, site, type, name), oldest first. */
function requestsOf(companyId: string): string[] {
  const out = localSql(
    `select number || '|' || is_test || '|' || site_id || '|' || type || '|' || customer_name
     from public.requests where company_id = '${companyId}' order by created_at, number`,
  );
  return out === "" ? [] : out.split("\n");
}

beforeAll(() => {
  localSql(
    `insert into public.companies (id, slug, name, default_locale) values
       ('${company.x}', '${slug.x}', '{"en": "API X", "ar": "واجهة س"}', 'en'),
       ('${company.y}', '${slug.y}', '{"en": "API Y", "ar": "واجهة ص"}', 'ar');
     insert into public.sites (id, company_id, slug, live_commit_sha, mode, hostnames, modules, turnstile_group) values
       ('${site.x}', '${company.x}', '${slug.x}', repeat('c', 40), 'production', '["${hostX}"]', '${MODULES}', 'prod_01'),
       ('${site.y}', '${company.y}', '${slug.y}', repeat('d', 40), 'demo', '[]', '${MODULES}', null);`,
  );
});

afterAll(() => {
  const ids = `'${company.x}', '${company.y}'`;
  localSql(
    `delete from public.requests where company_id in (${ids});
     delete from public.services where company_id in (${ids});
     delete from public.sites where company_id in (${ids});
     delete from public.companies where id in (${ids});`,
  );
});

describe("forms against the local database (acceptance criterion 1)", () => {
  it("a valid enquiry from a registered production hostname gets the next number", async () => {
    const { app: target } = app();
    const first = await submit(target, "enquiry", ORIGIN_X);
    expect(first.status).toBe(201);
    expect(first.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN_X);
    await expect(first.json()).resolves.toMatchObject({ number: 1, reference: "EQ-0001" });
    const second = await submit(target, "enquiry", ORIGIN_X, { customer_name: "Omar" });
    await expect(second.json()).resolves.toMatchObject({ number: 2, reference: "EQ-0002" });
    expect(requestsOf(company.x)).toEqual([
      `1|false|${site.x}|enquiry|Layla Haddad`,
      `2|false|${site.x}|enquiry|Omar`,
    ]);
  });

  it("the same from a demo hostname is stored with is_test = true, numbered on its own", async () => {
    const { app: target } = app("development");
    const res = await submit(target, "quote", ORIGIN_Y);
    expect(res.status).toBe(201);
    await expect(res.json()).resolves.toMatchObject({ number: 1, reference: "TEST-QT-0001" });
    expect(requestsOf(company.y)).toEqual([`1|true|${site.y}|quote|Layla Haddad`]);
  });

  it("refuses an unknown origin and stores nothing", async () => {
    const { app: target } = app();
    const before = requestsOf(company.x).length;
    const res = await submit(target, "enquiry", "https://www.not-registered.example.test");
    expect(res.status).toBe(403);
    expect(requestsOf(company.x)).toHaveLength(before);
  });

  it("the dev Worker stores even a production site's submission as a test", async () => {
    const { app: target } = app("development");
    const res = await submit(target, "enquiry", ORIGIN_X, { customer_name: "Dev visitor" });
    expect(res.status).toBe(201);
    await expect(res.json()).resolves.toMatchObject({ reference: "TEST-EQ-0001" });
    expect(requestsOf(company.x)).toContain(`1|true|${site.x}|enquiry|Dev visitor`);
  });

  it("a quote records the chosen service; another company's service is refused by name (P1-10)", async () => {
    const service = { x: randomUUID(), y: randomUUID() };
    localSql(
      `insert into public.services (id, company_id, name, sort) values
         ('${service.x}', '${company.x}', '{"en": "Deep clean", "ar": "تنظيف عميق"}', 1),
         ('${service.y}', '${company.y}', '{"en": "Car wash"}', 1);
       -- The catalog trigger marked the sites pending; the catalog-update tests expect them idle.
       update public.sites set changes_pending_since = null, last_change_at = null
       where id in ('${site.x}', '${site.y}');`,
    );
    const { app: target } = app();
    const res = await submit(target, "quote", ORIGIN_X, { service_id: service.x });
    expect(res.status).toBe(201);
    expect(
      localSql(
        `select d.service_id || '|' || (d.service_name ->> 'ar')
         from public.quote_details d join public.requests r on r.id = d.request_id
         where r.company_id = '${company.x}'`,
      ),
    ).toBe(`${service.x}|تنظيف عميق`);
    const refused = await submit(target, "quote", ORIGIN_X, { service_id: service.y });
    expect(refused.status).toBe(400);
    expect(((await refused.json()) as { error: { fields?: string[] } }).error.fields).toEqual([
      "service_id",
    ]);
    // Leave the company's requests as the later tests count them.
    localSql(
      `delete from public.requests where id in (
         select request_id from public.quote_details where company_id = '${company.x}')`,
    );
  });

  it("refuses a quote once the site's quotes module is off (the database checks it too)", async () => {
    localSql(
      `update public.sites set modules = '{"display": {"enabled": true}}' where id = '${site.x}'`,
    );
    try {
      // A fresh app: the Worker's site cache would still say "on" for a minute.
      const { app: target } = app();
      const res = await submit(target, "quote", ORIGIN_X);
      expect(res.status).toBe(403);
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
        "form_unavailable",
      );
      await expect(
        rpc.rpc("submit_request", {
          p_site_id: site.x,
          p_type: "quote",
          p_locale: "en",
          p_customer_name: "Direct",
          p_consent_text_version: "v1",
          p_phone: "+971500000000",
        }),
      ).rejects.toThrow("submit_request: module not enabled");
    } finally {
      localSql(`update public.sites set modules = '${MODULES}' where id = '${site.x}'`);
    }
  });
});

describe("the catalog-update tick against the local database (acceptance criterion 4)", () => {
  function makeDue() {
    localSql(
      `update public.sites
       set catalog_version = catalog_version + 1,
           changes_pending_since = now() - interval '5 minutes',
           last_change_at = now() - interval '3 minutes',
           last_build_status = 'idle', last_build_status_at = now() - interval '1 hour',
           last_build_run_id = null
       where id = '${site.x}'`,
    );
  }

  async function tick(): Promise<DispatchInputs[]> {
    const dispatched: DispatchInputs[] = [];
    await runCatalogUpdates({
      supabase: rpc,
      dispatcher: {
        async dispatch(inputs) {
          dispatched.push(inputs);
          return { runId: 9_000_000 + dispatched.length };
        },
      },
      log: () => {},
    });
    // Other local sites may be due too; only ours matters here.
    return dispatched.filter((inputs) => inputs.site === slug.x);
  }

  it("triggers exactly one rebuild per idle pending site, with its live commit", async () => {
    makeDue();
    expect(await tick()).toEqual([
      { site: slug.x, commit: "c".repeat(40), reason: "catalog-change" },
    ]);
    expect(
      localSql(
        `select last_build_status || '|' || last_build_run_id from public.sites where id = '${site.x}'`,
      ),
    ).toBe("queued|9000001");
    // The next tick finds the build in flight.
    expect(await tick()).toEqual([]);
  });

  it("triggers none while a build is running, even with newer edits pending", async () => {
    makeDue();
    localSql(
      `update public.sites set last_build_status = 'building', last_build_status_at = now() - interval '1 minute'
       where id = '${site.x}'`,
    );
    expect(await tick()).toEqual([]);
    expect(localSql(`select last_build_status from public.sites where id = '${site.x}'`)).toBe(
      "building",
    );
  });
});

describe("the daily job against the local database", () => {
  it("deletes test submissions older than 7 days and keeps the rest", async () => {
    const { app: target } = app("development");
    const res = await submit(target, "enquiry", ORIGIN_Y, { customer_name: "Old demo visitor" });
    expect(res.status).toBe(201);
    localSql(
      `update public.requests set created_at = now() - interval '8 days'
       where company_id = '${company.y}' and customer_name = 'Old demo visitor'`,
    );
    const { lines, log } = fakeLog();
    await runScheduled(CRONS.daily, {
      env: {},
      rpc,
      storage: createServerStorage(stack.API_URL, stack.SECRET_KEY, (input, init) =>
        fetch(input, init),
      ),
      configProblems: [],
      notifications: { status: "disabled" },
      fetch: (input, init) => fetch(input, init),
      now: () => Date.now(),
      log,
    });
    expect(requestsOf(company.y).some((row) => row.endsWith("Old demo visitor"))).toBe(false);
    expect(requestsOf(company.y)).toContain(`1|true|${site.y}|quote|Layla Haddad`);
    expect(requestsOf(company.x)).toHaveLength(3);
    expect(lines.some((line) => line.includes('"event":"daily_test_request_purge"'))).toBe(true);
    expect(lines.filter((line) => line.includes("daily_step_failed"))).toEqual([]);
  });
});
