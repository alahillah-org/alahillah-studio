// Before a production publish switches anything (plan §19.1): every hostname in the plan must be
// set up and verified, either as a Workers Custom Domain of the router (path A: the zone is on our
// account) or as an active Cloudflare for SaaS custom hostname with an active certificate (path
// B). Otherwise the publish stops and prints the DNS records the customer must add.
//
//   node scripts/release/domains-check.ts --plan plan.json
//
// Environment: CLOUDFLARE_API_TOKEN (read access: Workers Scripts Read and SSL and Certificates
// Read are enough), CLOUDFLARE_ACCOUNT_ID, ROUTER_SERVICE (default alahillah-router), and for path
// B SAAS_ZONE_ID and SAAS_CNAME_TARGET (P1-12 sets them up).
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  customerRecords,
  findHostname,
  listWorkersDomains,
  summarize,
  type Api,
  type DnsRecord,
} from "@alahillah/router/domains";

export type DomainStatus = { host: string; ok: boolean; how: string; records: DnsRecord[] };

export async function checkDomains(args: {
  api: Api;
  hosts: string[];
  accountId: string;
  routerService: string;
  saas: { zoneId: string; cnameTarget: string } | null;
}): Promise<DomainStatus[]> {
  const custom = await listWorkersDomains(args.api, args.accountId);
  const statuses: DomainStatus[] = [];
  for (const host of args.hosts) {
    const domain = custom.find((d) => d.hostname === host);
    if (domain) {
      const ok = domain.service === args.routerService;
      statuses.push({
        host,
        ok,
        how: ok ? "Workers Custom Domain" : `Custom Domain of ${domain.service}`,
        records: [],
      });
      continue;
    }
    if (args.saas === null) {
      statuses.push({
        host,
        ok: false,
        how: "not set up (no Custom Domain; path B not configured)",
        records: [],
      });
      continue;
    }
    const found = await findHostname(args.api, args.saas.zoneId, host);
    if (!found) {
      statuses.push({
        host,
        ok: false,
        how: "not set up (no Custom Domain or custom hostname)",
        records: [],
      });
      continue;
    }
    const summary = summarize(found);
    statuses.push({
      host,
      ok: summary.live,
      how: summary.live
        ? "custom hostname, certificate active"
        : `custom hostname ${summary.status}, certificate ${summary.certificate}`,
      records: summary.live ? [] : customerRecords(found, args.saas.cnameTarget),
    });
  }
  return statuses;
}

async function main(argv: string[]) {
  const { values } = parseArgs({ args: argv, options: { plan: { type: "string" } }, strict: true });
  if (!values.plan) throw new Error("--plan is required");
  const plan = JSON.parse(readFileSync(values.plan, "utf8")) as { pointers: { host: string }[] };
  const token = process.env.CLOUDFLARE_API_TOKEN ?? "";
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID ?? "";
  if (token === "" || accountId === "")
    throw new Error("CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are required");
  const zoneId = process.env.SAAS_ZONE_ID ?? "";
  const cnameTarget = process.env.SAAS_CNAME_TARGET ?? "";
  const statuses = await checkDomains({
    api: { fetch, token },
    hosts: plan.pointers.map((p) => p.host),
    accountId,
    routerService: process.env.ROUTER_SERVICE ?? "alahillah-router",
    saas: zoneId && cnameTarget ? { zoneId, cnameTarget } : null,
  });
  for (const s of statuses) {
    console.log(`${s.ok ? "ok  " : "FAIL"} ${s.host}: ${s.how}`);
    for (const r of s.records)
      console.log(`     add ${r.type} ${r.name} → ${r.value} (${r.purpose})`);
  }
  if (statuses.some((s) => !s.ok)) {
    console.error(
      "::error::a domain is not set up or verified: see the records above (runbook domain-onboarding.md)",
    );
    process.exit(1);
  }
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
