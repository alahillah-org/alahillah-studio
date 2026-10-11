// Customer domains through the Cloudflare API (P0-04 spike, hardened in P1-12; runbook
// docs/runbooks/domain-onboarding.md). Entry points: scripts/domains/{add,status,remove}.mjs.
//
//   add    --path a --zone example.ae [--apply]           apex + www as Workers Custom Domains
//   add    --path b --hostname www.example.ae [--validation txt|http] [--apply]
//                                                        a Cloudflare for SaaS custom hostname
//   remove --path a|b --hostname <hostname> [--apply]
//   status --hostname <hostname>                         both paths; the records still missing
//   list
//
// `add` and `remove` are dry runs unless `--apply` is given: they read what exists, print the
// writes they would send, and send nothing. Customer hostnames are never put in wrangler.jsonc
// (a deploy replaces the Worker's routes and takes over Custom Domains; research P1-12 §6).
//
// Environment (the token is read here and never printed):
//   CLOUDFLARE_API_TOKEN  path A: Workers Scripts Edit (account) and Zone Read; path B: SSL and
//                         Certificates Edit on the SaaS zone (Read is enough for status and list)
//   CLOUDFLARE_ACCOUNT_ID account of the router Worker
//   ROUTER_WORKER         the router Worker's name (default alahillah-router)
//   SAAS_ZONE_ID          zone that holds the custom hostnames (path B, status, list)
//   SAAS_CNAME_TARGET     what customers point `www` at, for example sites.alahillah.com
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

export type WorkersDomain = {
  id: string;
  hostname: string;
  service: string;
  zone_id?: string;
  zone_name?: string;
};

/** One API write that `add` or `remove` would send; printed in a dry run. */
export type Write = {
  method: "PUT" | "POST" | "DELETE";
  path: string;
  body?: Record<string, unknown>;
  what: string;
};

export const DEFAULT_ROUTER_WORKER = "alahillah-router";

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

/** The certificate settings of every custom hostname: a DV certificate, minimum TLS 1.2. */
export function customHostnameSsl(validation: "txt" | "http") {
  return { method: validation, type: "dv", settings: { min_tls_version: "1.2" } };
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

/** The id of the active zone with exactly this name in the account, or an error. */
export async function zoneId(api: Api, accountId: string, zone: string): Promise<string> {
  const query = new URLSearchParams({ name: assertHostname(zone), "account.id": accountId });
  const found = await call<{ id: string; name: string; status: string }[]>(api, `/zones?${query}`);
  const match = found.result.find((z) => z.name === zone);
  if (!match) throw new Error(`Zone ${zone} is not in this account (path A needs it there)`);
  if (match.status !== "active") {
    throw new Error(`Zone ${zone} is ${match.status}: change the nameservers first (runbook §3)`);
  }
  return match.id;
}

/**
 * Path A: the apex and `www` of a customer zone on our account, each a Workers Custom Domain of
 * the router. A hostname already attached to the router is skipped; one attached to another
 * Worker stops the run (never take a hostname over silently).
 */
export async function planAddPathA(
  api: Api,
  accountId: string,
  zone: string,
  worker: string,
): Promise<Write[]> {
  const id = await zoneId(api, accountId, zone);
  const existing = await listWorkersDomains(api, accountId);
  const writes: Write[] = [];
  for (const hostname of [zone, `www.${zone}`]) {
    const attached = existing.find((d) => d.hostname === hostname);
    if (attached && attached.service !== worker) {
      throw new Error(`${hostname} already serves Worker ${attached.service}; remove it first`);
    }
    if (attached) continue;
    writes.push({
      method: "PUT",
      path: `/accounts/${accountId}/workers/domains`,
      body: { hostname, service: worker, zone_id: id },
      what: `attach ${hostname} to ${worker}`,
    });
  }
  return writes;
}

/** Path B: one custom hostname (the customer's `www`), unless it already exists. */
export async function planAddPathB(
  api: Api,
  saasZoneId: string,
  hostname: string,
  validation: "txt" | "http",
): Promise<Write[]> {
  if (await findHostname(api, saasZoneId, hostname)) return [];
  return [
    {
      method: "POST",
      path: `/zones/${saasZoneId}/custom_hostnames`,
      body: { hostname: assertHostname(hostname), ssl: customHostnameSsl(validation) },
      what: `create custom hostname ${hostname}`,
    },
  ];
}

/** Path A: detach the hostname, only if it is attached to the router. */
export async function planRemovePathA(
  api: Api,
  accountId: string,
  hostname: string,
  worker: string,
): Promise<Write[]> {
  assertHostname(hostname);
  const attached = (await listWorkersDomains(api, accountId)).find((d) => d.hostname === hostname);
  if (!attached) return [];
  if (attached.service !== worker) {
    throw new Error(
      `${hostname} serves Worker ${attached.service}, not ${worker}; not touching it`,
    );
  }
  return [
    {
      method: "DELETE",
      path: `/accounts/${accountId}/workers/domains/${attached.id}`,
      what: `detach ${hostname} from ${worker}`,
    },
  ];
}

/** Path B: delete the custom hostname, if it exists. */
export async function planRemovePathB(
  api: Api,
  saasZoneId: string,
  hostname: string,
): Promise<Write[]> {
  const found = await findHostname(api, saasZoneId, hostname);
  if (!found) return [];
  return [
    {
      method: "DELETE",
      path: `/zones/${saasZoneId}/custom_hostnames/${found.id}`,
      what: `delete custom hostname ${hostname}`,
    },
  ];
}

/** Sends the planned writes in order; stops at the first refusal. */
export async function applyWrites(api: Api, writes: Write[]): Promise<void> {
  for (const write of writes) {
    await call<unknown>(api, write.path, {
      method: write.method,
      ...(write.body ? { body: JSON.stringify(write.body) } : {}),
    });
  }
}

/** Zone settings a path A zone needs (research P1-12 §1, §3, §8); printed by `add --path a`. */
export const PATH_A_ZONE_SETTINGS = [
  "SSL/TLS encryption mode: Full (strict)",
  "Always Use HTTPS: on",
  "Automatic HTTPS Rewrites: on",
  "Minimum TLS version: 1.2",
  "Browser Cache TTL: Respect Existing Headers (the router sets Cache-Control)",
  "HTTP Strict Transport Security (zone setting): off (the router sends HSTS)",
];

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

function validationOf(value: string | undefined): "txt" | "http" {
  if (value !== "txt" && value !== "http") throw new Error("--validation must be txt or http");
  return value;
}

function pathOf(value: string | undefined): "a" | "b" {
  if (value !== "a" && value !== "b") throw new Error("--path must be a or b");
  return value;
}

async function showStatus(api: Api, name: string): Promise<unknown> {
  assertHostname(name);
  const [domains, hostname] = await Promise.all([
    listWorkersDomains(api, env("CLOUDFLARE_ACCOUNT_ID")),
    process.env["SAAS_ZONE_ID"] ? findHostname(api, env("SAAS_ZONE_ID"), name) : null,
  ]);
  const domain = domains.find((d) => d.hostname === name);
  return {
    hostname: name,
    pathA: domain ? { worker: domain.service, zone: domain.zone_name ?? null } : null,
    pathB: hostname
      ? { ...summarize(hostname), records: customerRecords(hostname, env("SAAS_CNAME_TARGET")) }
      : null,
  };
}

export async function main(argv: string[], fetchImpl: Fetch = fetch): Promise<void> {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      path: { type: "string" },
      zone: { type: "string" },
      hostname: { type: "string" },
      validation: { type: "string", default: "txt" },
      apply: { type: "boolean", default: false },
    },
  });
  // `create` is the P0-04 name of `add --path b`.
  const command = positionals[0] === "create" ? "add" : positionals[0];
  const path = positionals[0] === "create" ? "b" : values.path;
  // Check the arguments before reading the token, so a typo never reaches the API.
  const validation = validationOf(values.validation);
  if (command === "add" || command === "remove") pathOf(path);
  const api: Api = { fetch: fetchImpl, token: env("CLOUDFLARE_API_TOKEN") };
  const worker = process.env["ROUTER_WORKER"] || DEFAULT_ROUTER_WORKER;
  const print = (value: unknown) => console.log(JSON.stringify(value, null, 2));

  if (command === "add" || command === "remove") {
    let writes: Write[];
    if (command === "add" && path === "a") {
      writes = await planAddPathA(api, env("CLOUDFLARE_ACCOUNT_ID"), values.zone ?? "", worker);
    } else if (command === "add") {
      writes = await planAddPathB(api, env("SAAS_ZONE_ID"), values.hostname ?? "", validation);
    } else if (path === "a") {
      writes = await planRemovePathA(
        api,
        env("CLOUDFLARE_ACCOUNT_ID"),
        values.hostname ?? "",
        worker,
      );
    } else {
      writes = await planRemovePathB(api, env("SAAS_ZONE_ID"), values.hostname ?? "");
    }
    if (values.apply) await applyWrites(api, writes);
    const name = command === "add" && path === "a" ? (values.zone ?? "") : (values.hostname ?? "");
    print({
      dryRun: !values.apply,
      writes: writes.map((w) => w.what),
      ...(values.apply && command === "add" && path === "b"
        ? { status: await showStatus(api, name) }
        : {}),
      ...(command === "add" && path === "a" ? { zoneSettings: PATH_A_ZONE_SETTINGS } : {}),
      ...(values.apply ? {} : { next: "Nothing was sent. Run again with --apply to send it." }),
    });
    return;
  }
  if (command === "status") {
    print(await showStatus(api, values.hostname ?? ""));
    return;
  }
  if (command === "list") {
    const [hostnames, domains] = await Promise.all([
      listHostnames(api, env("SAAS_ZONE_ID")),
      listWorkersDomains(api, env("CLOUDFLARE_ACCOUNT_ID")),
    ]);
    print({
      customHostnames: hostnames.map(summarize),
      workersCustomDomains: domains.map((d) => ({ hostname: d.hostname, worker: d.service })),
    });
    return;
  }
  throw new Error("Usage: domains.ts add|remove --path a|b ... [--apply] | status | list");
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
