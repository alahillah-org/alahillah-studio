// Customer domains through the Cloudflare API (P0-04 spike; runbook docs/runbooks/domain-onboarding.md).
//
//   node apps/router/scripts/domains.ts create --hostname www.example.ae [--validation txt|http]
//   node apps/router/scripts/domains.ts status --hostname www.example.ae
//   node apps/router/scripts/domains.ts list
//
// `create` and `status` manage Cloudflare for SaaS custom hostnames (path B: the customer keeps
// their DNS) and print the records the customer must add. `list` shows those and the Workers
// Custom Domains (path A: the customer's zone is on our account).
//
// Environment (the token is read here and never printed):
//   CLOUDFLARE_API_TOKEN  SSL and Certificates Edit on the SaaS zone (Read is enough for status
//                         and list), plus Workers Scripts Read on the account for `list`
//   SAAS_ZONE_ID          zone that holds the custom hostnames (a-hillah.com in the spike)
//   SAAS_CNAME_TARGET     what customers point `www` at, for example sites.a-hillah.com
//   CLOUDFLARE_ACCOUNT_ID account of the router Worker (for `list`)
import { parseArgs } from "node:util";
import { HOSTNAME } from "../src/route.ts";

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export type Api = { fetch: Fetch; token: string };

const API = "https://api.cloudflare.com/client/v4";
const PAGE_SIZE = 50;

/** A DNS record the customer adds at their DNS provider. */
export type DnsRecord = { type: "CNAME" | "TXT"; name: string; value: string; purpose: string };

/** The parts of a custom hostname this tool reads (Cloudflare returns more). */
export type CustomHostname = {
  id: string;
  hostname: string;
  status: string;
  ssl?: {
    status?: string;
    method?: string;
    validation_records?: { txt_name?: string; txt_value?: string }[];
    validation_errors?: { message?: string }[];
  };
  ownership_verification?: { type?: string; name?: string; value?: string };
  verification_errors?: string[];
};

export type WorkersDomain = { hostname: string; service: string; zone_name?: string };

type Envelope<T> = {
  success: boolean;
  errors?: { code?: number; message?: string }[];
  result: T;
  result_info?: { page?: number; total_pages?: number };
};

export function assertHostname(hostname: string): string {
  if (!HOSTNAME.test(hostname)) throw new Error(`Not a valid hostname: ${hostname}`);
  return hostname;
}

async function call<T>(api: Api, path: string, init: RequestInit = {}): Promise<Envelope<T>> {
  const res = await api.fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${api.token}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
  let body: Envelope<T>;
  try {
    body = (await res.json()) as Envelope<T>;
  } catch (notJson) {
    throw new Error(`Cloudflare API ${path}: HTTP ${res.status}, not JSON`, { cause: notJson });
  }
  if (!res.ok || !body.success) {
    const messages = (body.errors ?? []).map((e) => `${e.code ?? "?"} ${e.message ?? ""}`.trim());
    throw new Error(`Cloudflare API ${path}: HTTP ${res.status} ${messages.join("; ")}`);
  }
  return body;
}

/** Creates a custom hostname with a DV certificate (minimum TLS 1.2). */
export async function createHostname(
  api: Api,
  zoneId: string,
  hostname: string,
  validation: "txt" | "http",
): Promise<CustomHostname> {
  const created = await call<CustomHostname>(api, `/zones/${zoneId}/custom_hostnames`, {
    method: "POST",
    body: JSON.stringify({
      hostname: assertHostname(hostname),
      ssl: { method: validation, type: "dv", settings: { min_tls_version: "1.2" } },
    }),
  });
  // The creation response may not carry the validation tokens yet; read the hostname again.
  return (await call<CustomHostname>(api, `/zones/${zoneId}/custom_hostnames/${created.result.id}`))
    .result;
}

/** The custom hostname with this exact name, or null. */
export async function findHostname(
  api: Api,
  zoneId: string,
  hostname: string,
): Promise<CustomHostname | null> {
  const query = new URLSearchParams({ hostname: assertHostname(hostname) });
  const found = await call<CustomHostname[]>(api, `/zones/${zoneId}/custom_hostnames?${query}`);
  return found.result.find((h) => h.hostname === hostname) ?? null;
}

async function allPages<T>(api: Api, path: string): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= 100; page++) {
    const separator = path.includes("?") ? "&" : "?";
    const body = await call<T[]>(api, `${path}${separator}page=${page}&per_page=${PAGE_SIZE}`);
    items.push(...body.result);
    if (page >= (body.result_info?.total_pages ?? 1)) return items;
  }
  throw new Error(`Too many pages for ${path}`);
}

export async function listHostnames(api: Api, zoneId: string): Promise<CustomHostname[]> {
  return allPages<CustomHostname>(api, `/zones/${zoneId}/custom_hostnames`);
}

export async function listWorkersDomains(api: Api, accountId: string): Promise<WorkersDomain[]> {
  return (await call<WorkersDomain[]>(api, `/accounts/${accountId}/workers/domains`)).result;
}

/**
 * Every record the customer must add for path B: the `www` CNAME, the ownership TXT and any
 * certificate validation TXT Cloudflare asks for. Empty values are left out.
 */
export function customerRecords(hostname: CustomHostname, cnameTarget: string): DnsRecord[] {
  const records: DnsRecord[] = [
    { type: "CNAME", name: hostname.hostname, value: cnameTarget, purpose: "traffic" },
  ];
  const ownership = hostname.ownership_verification;
  if (ownership?.type === "txt" && ownership.name && ownership.value) {
    records.push({
      type: "TXT",
      name: ownership.name,
      value: ownership.value,
      purpose: "ownership",
    });
  }
  for (const record of hostname.ssl?.validation_records ?? []) {
    if (record.txt_name && record.txt_value) {
      records.push({
        type: "TXT",
        name: record.txt_name,
        value: record.txt_value,
        purpose: "certificate",
      });
    }
  }
  return records;
}

/** A short status line: live only when both the hostname and its certificate are active. */
export function summarize(hostname: CustomHostname): {
  hostname: string;
  status: string;
  certificate: string;
  live: boolean;
  problems: string[];
} {
  const certificate = hostname.ssl?.status ?? "unknown";
  const problems = [
    ...(hostname.verification_errors ?? []),
    ...(hostname.ssl?.validation_errors ?? []).map((e) => e.message ?? "").filter(Boolean),
  ];
  return {
    hostname: hostname.hostname,
    status: hostname.status,
    certificate,
    live: hostname.status === "active" && certificate === "active",
    problems,
  };
}

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

async function main(argv: string[]) {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      hostname: { type: "string" },
      validation: { type: "string", default: "txt" },
    },
  });
  const api: Api = { fetch, token: env("CLOUDFLARE_API_TOKEN") };
  const command = positionals[0];

  if (command === "create" || command === "status") {
    const zoneId = env("SAAS_ZONE_ID");
    const target = env("SAAS_CNAME_TARGET");
    const name = values.hostname ?? "";
    let hostname: CustomHostname | null;
    if (command === "create") {
      if (values.validation !== "txt" && values.validation !== "http") {
        throw new Error("--validation must be txt or http");
      }
      hostname = await createHostname(api, zoneId, name, values.validation);
    } else {
      hostname = await findHostname(api, zoneId, name);
      if (!hostname) throw new Error(`No custom hostname ${name} in this zone`);
    }
    console.log(
      JSON.stringify(
        { ...summarize(hostname), records: customerRecords(hostname, target) },
        null,
        2,
      ),
    );
    return;
  }
  if (command === "list") {
    const [hostnames, domains] = await Promise.all([
      listHostnames(api, env("SAAS_ZONE_ID")),
      listWorkersDomains(api, env("CLOUDFLARE_ACCOUNT_ID")),
    ]);
    console.log(
      JSON.stringify(
        {
          customHostnames: hostnames.map(summarize),
          workersCustomDomains: domains.map((d) => ({ hostname: d.hostname, worker: d.service })),
        },
        null,
        2,
      ),
    );
    return;
  }
  throw new Error("Usage: domains.ts create|status --hostname <hostname> | list");
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
