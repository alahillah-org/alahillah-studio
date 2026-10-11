// Router error-rate check (P1-12; runbook docs/runbooks/workers.md). Cloudflare has no Workers
// error-rate alert below Enterprise, so router-health.yml runs this every hour: it asks
// the GraphQL Analytics API for the router's invocations in the last hour and exits 1
// (a failed run, which emails the team) when too many of them failed.
//
//   node apps/router/scripts/health.ts --script alahillah-router-dev
//
// "Failed" is any invocation status but success and clientDisconnected: an uncaught exception
// (1101) or exceeded resources (1102, 1027). The router catches its own errors and answers 503
// (`router_error` in Workers Logs); those count as successful invocations here, so Workers
// Issues reports them instead (runbook workers.md section 9.5).
//
// Environment: CLOUDFLARE_API_TOKEN (Account Analytics Read), CLOUDFLARE_ACCOUNT_ID.
import { parseArgs } from "node:util";

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const GRAPHQL = "https://api.cloudflare.com/client/v4/graphql";

export const WINDOW_MINUTES = 60;
/** Fewer requests than this in the window say nothing about an error rate. */
export const MIN_REQUESTS = 50;
/** More than 2 % failed invocations fails the check. */
export const MAX_ERROR_RATE = 0.02;

const QUERY = `query RouterHealth($account: string!, $script: string!, $start: Time!, $end: Time!) {
  viewer {
    accounts(filter: { accountTag: $account }) {
      workersInvocationsAdaptive(
        limit: 100
        filter: { scriptName: $script, datetime_geq: $start, datetime_leq: $end }
      ) {
        sum { requests errors }
        dimensions { status }
      }
    }
  }
}`;

export type Row = { sum: { requests: number; errors: number }; dimensions: { status: string } };

const HEALTHY = new Set(["success", "clientDisconnected"]);

export function evaluate(rows: Row[]): {
  requests: number;
  failed: number;
  rate: number;
  healthy: boolean;
  byStatus: Record<string, number>;
} {
  let requests = 0;
  let failed = 0;
  const byStatus: Record<string, number> = {};
  for (const row of rows) {
    requests += row.sum.requests;
    byStatus[row.dimensions.status] = (byStatus[row.dimensions.status] ?? 0) + row.sum.requests;
    if (!HEALTHY.has(row.dimensions.status)) failed += row.sum.requests;
  }
  const rate = requests === 0 ? 0 : failed / requests;
  const healthy = requests < MIN_REQUESTS || rate <= MAX_ERROR_RATE;
  return { requests, failed, rate, healthy, byStatus };
}

export function variables(account: string, script: string, now: Date) {
  const start = new Date(now.getTime() - WINDOW_MINUTES * 60_000);
  return { account, script, start: start.toISOString(), end: now.toISOString() };
}

export async function fetchRows(
  fetchImpl: Fetch,
  token: string,
  vars: ReturnType<typeof variables>,
): Promise<Row[]> {
  const res = await fetchImpl(GRAPHQL, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: QUERY, variables: vars }),
  });
  const body = (await res.json()) as {
    data?: { viewer?: { accounts?: { workersInvocationsAdaptive?: Row[] }[] } } | null;
    errors?: { message?: string }[] | null;
  };
  if (!res.ok || (body.errors && body.errors.length > 0)) {
    const messages = (body.errors ?? []).map((e) => e.message ?? "").join("; ");
    throw new Error(`GraphQL Analytics API: HTTP ${res.status} ${messages}`);
  }
  return body.data?.viewer?.accounts?.[0]?.workersInvocationsAdaptive ?? [];
}

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

async function main(argv: string[]) {
  const { values } = parseArgs({ args: argv, options: { script: { type: "string" } } });
  const script = values.script ?? "";
  if (!/^[a-z0-9-]+$/.test(script)) throw new Error("--script must be a Worker name");
  const vars = variables(env("CLOUDFLARE_ACCOUNT_ID"), script, new Date());
  const result = evaluate(await fetchRows(fetch, env("CLOUDFLARE_API_TOKEN"), vars));
  console.log(JSON.stringify({ script, windowMinutes: WINDOW_MINUTES, ...result }));
  if (!result.healthy) {
    console.error(
      `::error::${script}: ${result.failed} of ${result.requests} invocations failed in the last ` +
        `${WINDOW_MINUTES} minutes (limit ${MAX_ERROR_RATE * 100} %). Check Workers Logs.`,
    );
    process.exit(1);
  }
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
