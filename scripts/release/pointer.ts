// Reads or switches a hostname's live-release pointer in KV through the Cloudflare REST API
// (P0-03 spike; P1-11 reuses it for publish and rollback). Runs in CI only: laptops hold no
// write token (docs/runbooks/environments.md).
//
//   node scripts/release/pointer.ts get --host <hostname>
//   node scripts/release/pointer.ts set --host <hostname> --slug <slug> --release <id> \
//        --mode demo|live|suspended [--default-locale en|ar] [--note=<text>] \
//        [--expires-at <ISO date>] [--password-from-env]          (demos only, P0-04)
//        [--allow-unconfirmed] [--dry-run]
//   node scripts/release/pointer.ts redirect --host <non-canonical> --to <canonical host> \
//        [--slug <site>] [--allow-unconfirmed]
//
// A hostname that serves another site is never switched (or redirected) unless `--take-over` is
// given; the release workflows never pass it. `redirect --slug` also requires the target host to
// serve that site.
//
// A demo's expiry and password are kept when `set` runs without them (a new release or a
// rollback); `--expires-at` or `--password-from-env` replace one of them, `--drop-gate` removes
// both. `--expires-at` needs a full ISO date-time with Z or an offset, for example
// 2026-10-15T23:59:00+04:00 (end of the day in Dubai).
//
// `--password-from-env` reads the demo password from DEMO_PASSWORD (never from the command line,
// which would leave it in shell history and CI logs) and stores only its PBKDF2 hash.
//
// A demo pointer with an expiry is also stored with a KV expiration 30 days after it, so KV
// cleans up old demo hosts by itself (the router already answers 410 from `expiresAt`). With
// `--dry-run` nothing is sent: the write is printed (password hash redacted) instead.
//
// `set` also records the release it replaces as `previous` (P1-12): the router serves that
// release's content-hashed `_next/static/` files to browsers still holding one of its pages.
// Setting the release that is already live keeps the recorded `previous`.
//
// Pass the note as `--note=<text>`: a value that starts with "-" is otherwise read as an option.
//
// `set` and `redirect` read the value back and fail if it still differs after about a minute.
// With `--allow-unconfirmed` they print `"confirmed": false` instead: the write was accepted and
// cannot be taken back, so a caller that proves the switch by what the router serves (P0-05
// catalog-update) must not treat a slow read-back as a failed switch.
//
// Environment: CLOUDFLARE_API_TOKEN (Workers KV Storage Edit), CLOUDFLARE_ACCOUNT_ID,
// KV_NAMESPACE_ID. Prints one JSON line.
import { parseArgs } from "node:util";
import { hashPassword } from "@alahillah/router/demo";
import { HOSTNAME, parsePointer, parseRoute, routeKey, type Route } from "@alahillah/router/route";

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export type KvTarget = { fetch: Fetch; token: string; accountId: string; namespaceId: string };

const API = "https://api.cloudflare.com/client/v4";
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
  /** False only with `allowUnconfirmed`: the write succeeded but never read back in time. */
  confirmed: boolean;
};

type SwitchContext = {
  note: string;
  actor: string;
  run: string;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /**
   * A demo's expiry and password survive a new release or a rollback unless this is set:
   * the release workflows rewrite the whole pointer and must never make a private demo public.
   */
  dropGate?: boolean;
  /**
   * Allow switching a hostname that currently serves ANOTHER site (security review M1). Never set
   * by the release workflows: a site.json naming another company's domain must stop the run.
   */
  takeOver?: boolean;
  /** For redirects: the site the redirect belongs to; its target must serve this slug. */
  slug?: string;
  /** Return `confirmed: false` instead of failing when the read-back never matches. */
  allowUnconfirmed?: boolean;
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

/**
 * Pauses between read-backs, about a minute in total. KV is eventually consistent (writes "can
 * take up to 60 seconds" to be seen elsewhere), and on 2026-10-03 a REST read still returned the
 * old pointer 5 to about 60 seconds after a successful write (P0-05 runs 37107251259 and
 * 37107586672), while the router already served the new release.
 */
const READ_BACK_PAUSES_MS = [1_000, 2_000, 4_000, 8_000, 15_000, 15_000, 15_000];

/** The stored form of a route; demo settings only when present (expiry as an ISO date). */
export function serializeRoute(route: Route): string {
  const value: Record<string, string> = {
    slug: route.slug,
    release: route.release,
    mode: route.mode,
    defaultLocale: route.defaultLocale,
  };
  if (route.previous !== undefined) value["previous"] = route.previous;
  if (route.demo?.expiresAt !== undefined) {
    value["expiresAt"] = new Date(route.demo.expiresAt).toISOString();
  }
  if (route.demo?.password) value["passwordHash"] = route.demo.password.stored;
  return JSON.stringify(value);
}

/**
 * The release the new pointer replaces, for the router's `_next/static/` fallback: the stored
 * release when it differs, else the one the stored pointer already recorded. Only for the same
 * site; another site's files are never named.
 */
export function withPrevious(route: Route, stored: string | null): Route {
  const { previous: _ignored, ...rest } = route;
  if (stored === null) return rest;
  let before: Route | null;
  try {
    before = parseRoute(JSON.parse(stored));
  } catch (_notJson) {
    return rest; // A corrupt pointer names no release to fall back to.
  }
  if (!before || before.slug !== route.slug) return rest;
  const previous = before.release !== route.release ? before.release : before.previous;
  return previous === undefined ? rest : { ...rest, previous };
}

/** The mode of a stored site pointer, or null (missing, a redirect, or not a valid pointer). */
function modeOf(stored: string | null): Route["mode"] | null {
  if (stored === null) return null;
  try {
    return parseRoute(JSON.parse(stored))?.mode ?? null;
  } catch (_notJson) {
    return null;
  }
}

/** The previous pointer's demo gate, field by field, under the new route's own settings. */
export function keepGate(route: Route, previous: string | null): Route {
  if (route.mode !== "demo" || previous === null) return route;
  let before: Route | null;
  try {
    before = parseRoute(JSON.parse(previous));
  } catch (_notJson) {
    return route; // A corrupt pointer has no gate to keep.
  }
  if (!before?.demo) return route;
  return { ...route, demo: { ...before.demo, ...route.demo } };
}

export async function setPointer(
  target: KvTarget,
  host: string,
  route: Route,
  context: SwitchContext,
): Promise<SwitchResult> {
  // Validate before any network call, then again after the kept gate is merged in: the exact
  // bytes that will be stored, demo settings included.
  const requested = serializeRoute(route);
  if (!parseRoute(JSON.parse(requested))) {
    throw new Error(`Refusing to write an invalid pointer: ${redactPointer(requested)}`);
  }
  const previous = await getPointer(target, host);
  const owner = siteSlugOf(previous);
  if (owner !== null && owner !== route.slug && !context.takeOver) {
    throw new Error(`${host} serves site ${owner}; refusing to switch it to ${route.slug}`);
  }
  // A suspended pointer cannot keep a demo's password or expiry, so a demo suspended and later
  // restored would come back public and without an expiry. Demos end by expiry or deletion.
  if (route.mode === "suspended" && modeOf(previous) === "demo") {
    throw new Error(`${host} is a demo; demos are not suspended (let it expire or delete it)`);
  }
  // Another site's demo gate is never carried over (only with --take-over can that happen).
  const gated = context.dropGate || owner !== route.slug ? route : keepGate(route, previous);
  const next = withPrevious(gated, previous);
  const value = serializeRoute(next);
  const valid = parseRoute(JSON.parse(value));
  if (!valid) throw new Error(`Refusing to write an invalid pointer: ${redactPointer(value)}`);
  const { wroteAt, confirmed } = await writeAndReadBack(
    target,
    host,
    value,
    previous,
    context,
    kvExpiration(valid),
  );
  return { host, previous, previousRelease: releaseOf(previous), next: valid, wroteAt, confirmed };
}

/**
 * How long KV keeps a demo pointer (P0-04, P0-05): the router answers an expired demo with 410
 * from `expiresAt`; KV deletes the key 30 days later so old demo hosts don't pile up. Live
 * pointers and redirects never expire. Seconds since the epoch, as the KV API expects.
 */
export const DEMO_KV_GRACE_MS = 30 * 24 * 60 * 60 * 1000;

export function kvExpiration(route: Route): number | undefined {
  const expiresAt = route.demo?.expiresAt;
  if (route.mode !== "demo" || expiresAt === undefined) return undefined;
  return Math.floor((expiresAt + DEMO_KV_GRACE_MS) / 1000);
}

/** The site a stored pointer serves, or null (missing, a redirect, or not a valid pointer). */
export function siteSlugOf(stored: string | null): string | null {
  if (stored === null) return null;
  try {
    const pointer = parsePointer(JSON.parse(stored));
    return pointer?.kind === "site" ? pointer.route.slug : null;
  } catch (_notJson) {
    return null;
  }
}

/** "site", "redirect", or null when the stored value is missing or not a valid pointer. */
function pointerKind(stored: string | null): "site" | "redirect" | null {
  if (stored === null) return null;
  try {
    return parsePointer(JSON.parse(stored))?.kind ?? null;
  } catch (_notJson) {
    return null;
  }
}

/** Points a non-canonical host (for example the apex) at the canonical one (P0-04). */
export async function setRedirect(
  target: KvTarget,
  host: string,
  to: string,
  context: SwitchContext,
): Promise<{
  host: string;
  previous: string | null;
  redirect: string;
  wroteAt: number;
  confirmed: boolean;
}> {
  if (assertHostname(host) === assertHostname(to)) {
    throw new Error("A host cannot redirect to itself");
  }
  const value = JSON.stringify({ redirect: to });
  if (parsePointer(JSON.parse(value))?.kind !== "redirect") {
    throw new Error(`Refusing to write an invalid redirect: ${value}`);
  }
  // Only ever redirect to a host that serves a site: no chains, no loops (apex ⇄ www).
  // The canonical host may have been switched seconds ago by the same run: REST reads can lag
  // writes by up to about a minute (P0-05), so wait for it like the read-back does (review #11).
  const sleep = context.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let destination = await getPointer(target, to);
  for (const pause of READ_BACK_PAUSES_MS) {
    if (
      pointerKind(destination) === "site" &&
      (context.slug === undefined || siteSlugOf(destination) === context.slug)
    )
      break;
    await sleep(pause);
    destination = await getPointer(target, to);
  }
  if (pointerKind(destination) !== "site") {
    throw new Error(`${to} must already serve a site (its pointer is missing or a redirect)`);
  }
  const previous = await getPointer(target, host);
  if (context.slug !== undefined) {
    if (siteSlugOf(destination) !== context.slug) {
      throw new Error(`${to} does not serve site ${context.slug}`);
    }
    const owner = siteSlugOf(previous);
    if (owner !== null && owner !== context.slug && !context.takeOver) {
      throw new Error(`${host} serves site ${owner}; refusing to redirect it for ${context.slug}`);
    }
  }
  const { wroteAt, confirmed } = await writeAndReadBack(target, host, value, previous, context);
  return { host, previous, redirect: to, wroteAt, confirmed };
}

async function writeAndReadBack(
  target: KvTarget,
  host: string,
  value: string,
  previous: string | null,
  context: SwitchContext,
  expiration?: number,
): Promise<{ wroteAt: number; confirmed: boolean }> {
  const key = routeKey(assertHostname(host));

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
  // `expiration` (epoch seconds) goes in the query string, beside the multipart value and
  // metadata (Cloudflare KV "Write key-value pair with metadata").
  const url =
    expiration === undefined
      ? valueUrl(target, key)
      : `${valueUrl(target, key)}?expiration=${expiration}`;
  const res = await target.fetch(url, {
    method: "PUT",
    headers: { Authorization: `Bearer ${target.token}` },
    body,
  });
  const wroteAt = now();
  if (!res.ok) throw new Error(`KV write failed: HTTP ${res.status} ${await res.text()}`);

  let readBack: string | null = null;
  for (let attempt = 0; attempt <= READ_BACK_PAUSES_MS.length; attempt++) {
    readBack = await getPointer(target, host);
    if (readBack === value) return { wroteAt, confirmed: true };
    const pause = READ_BACK_PAUSES_MS[attempt];
    if (pause !== undefined) await sleep(pause);
  }
  if (context.allowUnconfirmed) return { wroteAt, confirmed: false };
  // Redacted: these messages reach CI logs, and a password hash can be cracked offline.
  throw new Error(
    `KV read-back differs: wrote ${redactPointer(value)}, read ${String(redactPointer(readBack))}`,
  );
}

/** A stored value safe to print: a demo's password hash is replaced by "set". */
export function redactPointer(stored: string | null): string | null {
  if (stored === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(stored);
  } catch (_notJson) {
    return stored;
  }
  if (typeof value !== "object" || value === null || !("passwordHash" in value)) return stored;
  return JSON.stringify({ ...value, passwordHash: "set" });
}

/**
 * A KV namespace that exists only in memory (--dry-run): reads start empty, writes are logged
 * (password hashes redacted) and read back, so `set` and `redirect` run their whole path.
 */
export function dryRunKv(log: (line: string) => void): KvTarget {
  const store = new Map<string, string>();
  const fetchFn: Fetch = async (input, init) => {
    const url = new URL(input);
    const key = decodeURIComponent(url.pathname.split("/values/")[1] ?? "");
    if (init?.method === "PUT") {
      const value = String((init.body as FormData).get("value"));
      store.set(key, value);
      log(
        JSON.stringify({
          dryRun: true,
          kv: "put",
          key,
          value: JSON.parse(redactPointer(value) ?? "null") as unknown,
          expiration: url.searchParams.get("expiration"),
        }),
      );
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }
    const value = store.get(key);
    return value === undefined ? new Response("", { status: 404 }) : new Response(value);
  };
  return { fetch: fetchFn, token: "dry-run", accountId: "dry-run", namespaceId: "dry-run" };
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
      "expires-at": { type: "string" },
      "password-from-env": { type: "boolean", default: false },
      "drop-gate": { type: "boolean", default: false },
      "take-over": { type: "boolean", default: false },
      "allow-unconfirmed": { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
      to: { type: "string" },
    },
  });
  const target: KvTarget = values["dry-run"]
    ? dryRunKv((line) => console.error(line))
    : {
        fetch,
        token: env("CLOUDFLARE_API_TOKEN"),
        accountId: env("CLOUDFLARE_ACCOUNT_ID"),
        namespaceId: env("KV_NAMESPACE_ID"),
      };
  const host = values.host ?? "";
  if (positionals[0] === "get") {
    console.log(JSON.stringify({ host, value: redactPointer(await getPointer(target, host)) }));
    return;
  }
  const context = {
    note: values.note,
    actor: process.env.GITHUB_ACTOR ?? "unknown",
    run: process.env.GITHUB_RUN_ID ?? "local",
    dropGate: values["drop-gate"],
    takeOver: values["take-over"],
    ...(values.slug === undefined ? {} : { slug: values.slug }),
    allowUnconfirmed: values["allow-unconfirmed"],
  };
  if (positionals[0] === "set") {
    let passwordHash: string | undefined;
    if (values["password-from-env"]) {
      const password = process.env["DEMO_PASSWORD"];
      if (!password || password.length < 8) {
        throw new Error("DEMO_PASSWORD must be set and at least 8 characters long");
      }
      passwordHash = await hashPassword(password);
    }
    const expiresAt = values["expires-at"];
    if (expiresAt !== undefined && Date.parse(expiresAt) <= Date.now()) {
      throw new Error("--expires-at must be in the future");
    }
    const route = parseRoute({
      slug: values.slug,
      release: values.release,
      mode: values.mode,
      defaultLocale: values["default-locale"],
      expiresAt: values["expires-at"],
      passwordHash,
    });
    if (!route) {
      throw new Error(
        "--slug, --release, --mode (demo|live|suspended) and --default-locale must be valid; " +
          "--expires-at (an ISO date) and --password-from-env are for demos only",
      );
    }
    const result = await setPointer(target, host, route, context);
    // Never print a password hash: the log only needs to know that a password is set.
    console.log(
      JSON.stringify({
        ...result,
        previous: redactPointer(result.previous),
        next: JSON.parse(redactPointer(serializeRoute(result.next)) ?? "null"),
      }),
    );
    return;
  }
  if (positionals[0] === "redirect") {
    const result = await setRedirect(target, host, values.to ?? "", context);
    console.log(JSON.stringify({ ...result, previous: redactPointer(result.previous) }));
    return;
  }
  throw new Error("Usage: pointer.ts get|set|redirect --host <hostname> [...]");
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
