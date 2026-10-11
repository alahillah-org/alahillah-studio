// Polls a page until a given release answers, and reports how long that took (P0-03: measures
// publish and rollback switch times). Needs no credentials, so anyone can run it, for example
// from a laptop in the UAE to measure what visitors there see:
//
//   node scripts/release/wait-for-release.ts --url https://<host>/en/ --release <id> \
//        [--since <epoch ms of the KV write>] [--timeout 300] [--interval 1]
//
// A release counts as served when the router's `X-Release` header AND the page's
// `<meta name="release">` (stamped at build time) both name it: the pointer and the files agree.
// `--header-only` accepts the header alone, for a password-protected demo: the router answers
// with its password form, which carries `X-Release` but not the page (code review #6).
import { parseArgs } from "node:util";

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export type Observation = { status: number; header: string | null; meta: string | null };

const META = /<meta name="release" content="([^"]*)"/;

export async function observe(fetchFn: Fetch, url: string): Promise<Observation> {
  const res = await fetchFn(url, { headers: { "Cache-Control": "no-cache" }, redirect: "manual" });
  const body = await res.text();
  return {
    status: res.status,
    header: res.headers.get("x-release"),
    meta: META.exec(body)?.[1] ?? null,
  };
}

export type WaitOptions = {
  fetch: Fetch;
  url: string;
  release: string;
  /** When the switch happened (epoch ms); defaults to when polling starts. */
  since?: number;
  timeoutMs: number;
  intervalMs: number;
  headerOnly?: boolean;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
};

export type WaitResult = { release: string; seconds: number; attempts: number; url: string };

export async function waitForRelease(options: WaitOptions): Promise<WaitResult> {
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const log = options.log ?? (() => {});
  const start = options.since ?? now();
  let attempts = 0;
  let last = "";
  for (;;) {
    attempts++;
    let seen: string;
    try {
      const o = await observe(options.fetch, options.url);
      const pageMatches = options.headerOnly === true || o.meta === options.release;
      if (o.status === 200 && o.header === options.release && pageMatches) {
        return {
          release: options.release,
          seconds: (now() - start) / 1000,
          attempts,
          url: options.url,
        };
      }
      seen = `HTTP ${o.status}, X-Release ${o.header ?? "-"}, meta ${o.meta ?? "-"}`;
    } catch (error) {
      seen = `request failed: ${error instanceof Error ? error.message : String(error)}`;
    }
    if (seen !== last) {
      log(`${((now() - start) / 1000).toFixed(1)}s ${seen}`);
      last = seen;
    }
    if (now() - start >= options.timeoutMs) {
      throw new Error(
        `Release ${options.release} not served after ${options.timeoutMs / 1000}s (${seen})`,
      );
    }
    await sleep(options.intervalMs);
  }
}

/** A positive number from the command line; a typo must not mean "poll forever". */
export function positive(flag: string, value: string | undefined): number {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) throw new Error(`${flag} must be a positive number`);
  return number;
}

async function main(argv: string[]) {
  const { values } = parseArgs({
    args: argv,
    options: {
      url: { type: "string" },
      release: { type: "string" },
      since: { type: "string" },
      timeout: { type: "string", default: "300" },
      interval: { type: "string", default: "1" },
      "header-only": { type: "boolean", default: false },
    },
  });
  if (!values.url || !values.release) {
    throw new Error("Usage: wait-for-release.ts --url <url> --release <id> [--since <ms>]");
  }
  const timeout = positive("--timeout", values.timeout);
  const interval = positive("--interval", values.interval);
  const result = await waitForRelease({
    fetch,
    url: values.url,
    release: values.release,
    ...(values.since ? { since: positive("--since", values.since) } : {}),
    timeoutMs: timeout * 1000,
    intervalMs: interval * 1000,
    headerOnly: values["header-only"],
    log: (line) => console.error(line),
  });
  console.log(JSON.stringify(result));
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
