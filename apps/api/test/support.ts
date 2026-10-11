// Fakes for the api Worker's tests: the database (form_site, submit_request), Turnstile's
// siteverify, the rate limiters, the clock and a log sink. No network.
import { RpcError, type Rpc } from "@alahillah/data/server";
import { createApp, type ServicesResult } from "../src/app";
import type { FormsConfig } from "../src/config";
import type { Bindings, RateLimiter } from "../src/env";
import { createLogger } from "../src/log";
import type { NotificationsResult } from "../src/notify";
import { SITEVERIFY_URL } from "../src/turnstile";

/** 2026-10-05 12:00 in Dubai. */
export const NOW = Date.UTC(2026, 9, 5, 8, 0, 0);

export const SITE_A = "00000000-0000-4000-e000-00000000000a";
export const SITE_B = "00000000-0000-4000-e000-00000000000b";
export const SITE_C = "00000000-0000-4000-e000-00000000000c";

// Secrets in the real format, assembled at run time (the secrets scanner flags literal ones).
export const PROD_SECRET = ["0x", "4AAAAAAA", "test".repeat(6)].join("");
export const PREVIEW_SECRET = ["0x", "4BBBBBBB", "test".repeat(6)].join("");
/** Cloudflare's published always-pass test secret. */
export const TEST_SECRET = `1x${"0".repeat(31)}AA`;

export type Row = {
  site_id: string;
  slug: string;
  mode: "demo" | "production";
  modules: Record<string, unknown>;
  turnstile_group: string | null;
};

const QUOTES_ON = {
  display: { enabled: true },
  services: { enabled: true },
  quotes: { enabled: true },
};

/** Registered production hostnames → site rows. */
export const HOSTS: Record<string, Row> = {
  "www.company-a.example": {
    site_id: SITE_A,
    slug: "company-a",
    mode: "production",
    modules: QUOTES_ON,
    turnstile_group: "prod_01",
  },
  // Published hostnames, but the site is still a demo: test submissions only.
  "www.company-c.example": {
    site_id: SITE_C,
    slug: "company-c",
    mode: "demo",
    modules: { display: { enabled: true } },
    turnstile_group: "prod_01",
  },
};

/** Demo slugs (dev deployment: <slug>.demo.test). */
export const SLUGS: Record<string, Row> = {
  "company-b": {
    site_id: SITE_B,
    slug: "company-b",
    mode: "demo",
    modules: QUOTES_ON,
    turnstile_group: null,
  },
};

export type RpcCall = { fn: string; args: Record<string, unknown> };

export function fakeDatabase(options: { submitError?: Error; lookupError?: Error } = {}) {
  const calls: RpcCall[] = [];
  let next = 7;
  const rpc: Rpc = {
    async rpc(fn, args) {
      const record = args as Record<string, unknown>;
      calls.push({ fn, args: record });
      if (fn === "form_site") {
        if (options.lookupError) throw options.lookupError;
        const row =
          typeof record.p_hostname === "string"
            ? HOSTS[record.p_hostname]
            : typeof record.p_slug === "string"
              ? SLUGS[record.p_slug]
              : undefined;
        return row ? [row] : [];
      }
      if (fn === "submit_request") {
        if (options.submitError) throw options.submitError;
        // As the database: a test when the caller says so (it also forces demo-mode sites).
        return [
          {
            request_id: "00000000-0000-4000-f000-000000000001",
            request_number: next++,
            request_is_test: record.p_is_test === true,
          },
        ];
      }
      throw new RpcError(fn, 404, "PGRST202", "no such function");
    },
  };
  return { calls, rpc };
}

export type SiteverifyCall = Record<string, unknown>;

/**
 * Turnstile's siteverify. A token `pass:<hostname>:<action>` succeeds with that hostname and
 * action; `testing:<hostname>:<action>` also, but flagged as a test key's answer; `spent` fails
 * as a duplicate; anything else is invalid.
 */
export function fakeSiteverify(override?: () => Response | Promise<Response>) {
  const calls: SiteverifyCall[] = [];
  const fetch = async (url: string, init?: RequestInit): Promise<Response> => {
    if (url !== SITEVERIFY_URL) throw new Error(`unexpected fetch ${url}`);
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    calls.push(body);
    if (override) return override();
    const token = String(body.response);
    const [kind, hostname, action] = token.split(":");
    if (kind === "pass" || kind === "testing") {
      return Response.json({
        success: true,
        hostname,
        action,
        "error-codes": [],
        ...(kind === "testing" ? { metadata: { result_with_testing_key: true } } : {}),
      });
    }
    return Response.json({
      success: false,
      "error-codes": [token === "spent" ? "timeout-or-duplicate" : "invalid-input-response"],
    });
  };
  return { calls, fetch };
}

export function fakeLimiter(allowed = true) {
  const keys: string[] = [];
  const limiter: RateLimiter = {
    async limit({ key }) {
      keys.push(key);
      return { success: allowed };
    },
  };
  return { keys, limiter };
}

export function fakeLog() {
  const lines: string[] = [];
  return { lines, log: createLogger((line) => lines.push(line)) };
}

/** The production Worker. */
export const CONFIG: FormsConfig = {
  apiEnv: "production",
  supabaseUrl: "https://abcdefghijklmnopqrst.supabase.co",
  supabaseSecretKey: "sb_secret_fakefakefakefake",
  demoHostSuffix: null,
  turnstileTestMode: false,
};

/** The dev Worker: demo hosts <slug>.demo.test, and every submission is a test. */
export const DEV_CONFIG: Partial<FormsConfig> = {
  apiEnv: "development",
  demoHostSuffix: "demo.test",
};

export const ENV: Bindings = {
  TURNSTILE_SECRET_PROD_01: PROD_SECRET,
  TURNSTILE_SECRET_PREVIEW: PREVIEW_SECRET,
};

export function testApp(
  options: {
    config?: Partial<FormsConfig>;
    env?: Bindings;
    database?: ReturnType<typeof fakeDatabase>;
    siteverify?: ReturnType<typeof fakeSiteverify>;
    ipAllowed?: boolean;
    siteAllowed?: boolean;
    services?: (env: Bindings) => ServicesResult;
    notifications?: (env: Bindings) => NotificationsResult;
  } = {},
) {
  const database = options.database ?? fakeDatabase();
  const siteverify = options.siteverify ?? fakeSiteverify();
  const ip = fakeLimiter(options.ipAllowed ?? true);
  const site = fakeLimiter(options.siteAllowed ?? true);
  const { lines, log } = fakeLog();
  const env = options.env ?? ENV;
  const services = (): ServicesResult => ({
    ok: true,
    services: {
      config: { ...CONFIG, ...options.config },
      env,
      rpc: database.rpc,
      limiters: { ip: ip.limiter, site: site.limiter },
      fetch: siteverify.fetch,
      now: () => NOW,
    },
  });
  const app = createApp({
    log,
    services: options.services ?? services,
    now: () => NOW,
    ...(options.notifications ? { notifications: options.notifications } : {}),
  });
  return { app, services, database, siteverify, ipKeys: ip.keys, siteKeys: site.keys, lines, env };
}

/** A visitor's valid enquiry, as the page posts it. */
export function enquiry(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    locale: "ar",
    customer_name: "  Layla Haddad ",
    phone: "+971 50 123 4567",
    email: "Layla@Example.com",
    message: "Do you open on Fridays?\r\nThanks",
    consent_text_version: "2026-10",
    marketing_opt_in: false,
    website: "",
    elapsed_ms: 12_000,
    turnstile_token: "pass:www.company-a.example:enquiry",
    ...overrides,
  };
}

export function post(
  app: ReturnType<typeof testApp>["app"],
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) {
  return app.request(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://www.company-a.example",
      "CF-Connecting-IP": "203.0.113.7",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
