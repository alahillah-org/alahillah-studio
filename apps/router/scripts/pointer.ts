// Reads or switches a hostname's live-release pointer in KV through the Cloudflare REST API
// (P0-03 spike; P1-11 reuses it for publish and rollback). Runs in CI only: laptops hold no
// write token (docs/runbooks/environments.md).
//
//   node apps/router/scripts/pointer.ts get --host <hostname>
//   node apps/router/scripts/pointer.ts set --host <hostname> --slug <slug> --release <id> \
//        --mode demo|live [--default-locale en|ar] [--note=<text>]
//
// Pass the note as `--note=<text>`: a value that starts with "-" is otherwise read as an option.
//
// Environment: CLOUDFLARE_API_TOKEN (Workers KV Storage Edit), CLOUDFLARE_ACCOUNT_ID,
// KV_NAMESPACE_ID. Prints one JSON line; `set` reads the value back and fails if it differs.
import { parseArgs } from "node:util";
import { parseRoute, routeKey, type Route } from "../src/route.ts";

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export type KvTarget = { fetch: Fetch; token: string; accountId: string; namespaceId: string };

const API = "https://api.cloudflare.com/client/v4";
const HOSTNAME =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const MAX_NOTE = 200;

export function valueUrl(target: KvTarget, key: string): string {
  return `${API}/accounts/${target.accountId}/storage/kv/namespaces/${target.namespaceId}/values/${encodeURIComponent(key)}`;
}

export function assertHostname(host: string): string {
  if (!HOSTNAME.test(host)) throw new Error(`Not a valid hostname: ${host}`);
  return host;
}

/** The current pointer, null when the hostname has none. */
export async function getPointer(target: KvTarget, host: string): Promise<string | null> {
  const res = await target.fetch(valueUrl(target, routeKey(assertHostname(host))), {
    headers: { Authorization: `Bearer ${target.token}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`KV read failed: HTTP ${res.status} ${await res.text()}`);
  return res.text();
}

export type SwitchResult = {
  host: string;
  /** The raw stored value before the switch (for the log). */
  previous: string | null;
  /** Its release id when it was a valid pointer: the only value safe to reuse (rollback). */
  previousRelease: string | null;
  next: Route;
  wroteAt: number;
};

type SwitchContext = {
  note: string;
  actor: string;
  run: string;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

/** Release of a stored pointer, or null when it is missing or not a valid pointer. */
export function releaseOf(stored: string | null): string | null {
  if (stored === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(stored);
  } catch (_notJson) {
    return null; // A corrupt pointer must not block writing a good one over it.
  }
  return parseRoute(value)?.release ?? null;
}

/** Read-after-write through the REST API is not documented as immediate, so retry briefly. */
const READ_BACK_ATTEMPTS = 5;

export async function setPointer(
  target: KvTarget,
  host: string,
  route: Route,
  context: SwitchContext,
): Promise<SwitchResult> {
  const valid = parseRoute(route);
  if (!valid) throw new Error(`Refusing to write an invalid pointer: ${JSON.stringify(route)}`);
  const key = routeKey(assertHostname(host));
  const value = JSON.stringify({
    slug: valid.slug,
    release: valid.release,
    mode: valid.mode,
    defaultLocale: valid.defaultLocale,
  });
  const previous = await getPointer(target, host);

  const body = new FormData();
  body.set("value", value);
  body.set(
    "metadata",
    JSON.stringify({
      previous: releaseOf(previous),
      note: context.note.slice(0, MAX_NOTE),
      actor: context.actor,
      run: context.run,
    }),
  );
  const now = context.now ?? Date.now;
  const sleep = context.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const res = await target.fetch(valueUrl(target, key), {
    method: "PUT",
    headers: { Authorization: `Bearer ${target.token}` },
    body,
  });
  const wroteAt = now();
  if (!res.ok) throw new Error(`KV write failed: HTTP ${res.status} ${await res.text()}`);

  let readBack: string | null = null;
  for (let attempt = 1; attempt <= READ_BACK_ATTEMPTS; attempt++) {
    readBack = await getPointer(target, host);
    if (readBack === value) {
      return { host, previous, previousRelease: releaseOf(previous), next: valid, wroteAt };
    }
    if (attempt < READ_BACK_ATTEMPTS) await sleep(1000);
  }
  throw new Error(`KV read-back differs: wrote ${value}, read ${String(readBack)}`);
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
      host: { type: "string" },
      slug: { type: "string" },
      release: { type: "string" },
      mode: { type: "string" },
      "default-locale": { type: "string" },
      note: { type: "string", default: "" },
    },
  });
  const target: KvTarget = {
    fetch,
    token: env("CLOUDFLARE_API_TOKEN"),
    accountId: env("CLOUDFLARE_ACCOUNT_ID"),
    namespaceId: env("KV_NAMESPACE_ID"),
  };
  const host = values.host ?? "";
  if (positionals[0] === "get") {
    console.log(JSON.stringify({ host, value: await getPointer(target, host) }));
    return;
  }
  if (positionals[0] === "set") {
    const route = parseRoute({
      slug: values.slug,
      release: values.release,
      mode: values.mode,
      defaultLocale: values["default-locale"],
    });
    if (!route) {
      throw new Error("--slug, --release, --mode (demo|live) and --default-locale must be valid");
    }
    const result = await setPointer(target, host, route, {
      note: values.note,
      actor: process.env.GITHUB_ACTOR ?? "unknown",
      run: process.env.GITHUB_RUN_ID ?? "local",
    });
    console.log(JSON.stringify(result));
    return;
  }
  throw new Error("Usage: pointer.ts get|set --host <hostname> [...]");
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
