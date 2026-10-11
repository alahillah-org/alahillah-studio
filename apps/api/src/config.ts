// Configuration from Worker vars (wrangler.jsonc) and secrets (set by a human in the Cloudflare
// dashboard): the catalog-update cron and the forms. Problems are reported by NAME only, never with
// the value.

import type { Bindings, RateLimiter } from "./env";
import type { Repository } from "./github";

export type CatalogUpdateConfig = {
  supabaseUrl: string;
  supabaseSecretKey: string;
  repository: Repository;
  workflow: string;
  ref: string;
  appClientId: string;
  appInstallationId: string;
  appPrivateKey: string;
};

export type ConfigResult =
  { ok: true; config: CatalogUpdateConfig } | { ok: false; problems: string[] };

const CHECKS = {
  SUPABASE_URL: /^https:\/\/[a-z0-9]{20}\.supabase\.co$/,
  // A new-model secret key; never a publishable key or a legacy service_role JWT.
  SUPABASE_SECRET_KEY: /^sb_secret_[A-Za-z0-9_-]{10,}$/,
  GITHUB_REPOSITORY: /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/,
  GITHUB_WORKFLOW: /^[a-z0-9-]+\.ya?ml$/,
  // A branch name: no "..", no leading "-", no refs/ prefix needed.
  GITHUB_REF: /^(?!-)(?!.*\.\.)[A-Za-z0-9._/-]{1,100}$/,
  GITHUB_APP_CLIENT_ID: /^Iv[A-Za-z0-9.]{6,40}$/,
  GITHUB_APP_INSTALLATION_ID: /^[1-9][0-9]{0,15}$/,
  GITHUB_APP_PRIVATE_KEY: /^\s*-{5}BEGIN PRIVATE KEY-{5}/,
} as const;

type Name = keyof typeof CHECKS;

export function readConfig(env: Partial<Record<Name, unknown>>): ConfigResult {
  const problems: string[] = [];
  const value = (name: Name): string => {
    const raw = env[name];
    if (typeof raw !== "string" || !CHECKS[name].test(raw)) {
      problems.push(name);
      return "";
    }
    return raw;
  };
  const config = {
    supabaseUrl: value("SUPABASE_URL"),
    supabaseSecretKey: value("SUPABASE_SECRET_KEY"),
    repository: value("GITHUB_REPOSITORY"),
    workflow: value("GITHUB_WORKFLOW"),
    ref: value("GITHUB_REF"),
    appClientId: value("GITHUB_APP_CLIENT_ID"),
    appInstallationId: value("GITHUB_APP_INSTALLATION_ID"),
    appPrivateKey: value("GITHUB_APP_PRIVATE_KEY"),
  };
  if (problems.length > 0) return { ok: false, problems };
  const [owner = "", name = ""] = config.repository.split("/");
  return { ok: true, config: { ...config, repository: { owner, name } } };
}

// Forms -------------------------------------------------------------------------------------------

export type ApiEnv = "production" | "development" | "local";

export type FormsConfig = {
  apiEnv: ApiEnv;
  supabaseUrl: string;
  supabaseSecretKey: string;
  /** dev only: demo hosts are `<slug>.<suffix>`. Null in production. */
  demoHostSuffix: string | null;
  /** local only: verify against Cloudflare's test secrets (hostname "example.com", no action). */
  turnstileTestMode: boolean;
};

export type FormsConfigResult =
  | { ok: true; config: FormsConfig; limiters: { ip: RateLimiter; site: RateLimiter } }
  | { ok: false; problems: string[] };

const API_ENVS: readonly ApiEnv[] = ["production", "development", "local"];
const LOCAL_SUPABASE_URL = /^http:\/\/(127\.0\.0\.1|localhost):[0-9]{2,5}$/;
const HOSTNAME = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;
const GROUP = /^[a-z0-9]+(_[a-z0-9]+)*$/;
/** A real widget secret. Cloudflare's published test secrets are `1x…AA`, `2x…AA`, `3x…AA`. */
const TURNSTILE_SECRET = /^0x[A-Za-z0-9_-]{20,}$/;
const TURNSTILE_TEST_SECRET = /^[123]x0+AA$/;

function isLimiter(value: unknown): value is RateLimiter {
  return (
    typeof value === "object" &&
    value !== null &&
    "limit" in value &&
    typeof value.limit === "function"
  );
}

export type SupabaseSettings = {
  apiEnv: ApiEnv;
  url: string;
  secretKey: string;
  urlIsLocal: boolean;
};

/**
 * The deployment and its Supabase project. A local stack URL (http://127.0.0.1) is accepted only
 * when API_ENV is local. Problems are pushed by name.
 */
export function readSupabase(env: Bindings, problems: string[]): SupabaseSettings | null {
  const apiEnv = API_ENVS.find((name) => name === env.API_ENV);
  if (apiEnv === undefined) problems.push("API_ENV");
  const url = typeof env.SUPABASE_URL === "string" ? env.SUPABASE_URL : "";
  const urlIsLocal = LOCAL_SUPABASE_URL.test(url);
  // Local mode relaxes the origin rules, so it runs against the local stack only, and a hosted
  // deployment never against it.
  if (apiEnv === "local" ? !urlIsLocal : !CHECKS.SUPABASE_URL.test(url)) {
    problems.push("SUPABASE_URL");
  }
  const secretKey = typeof env.SUPABASE_SECRET_KEY === "string" ? env.SUPABASE_SECRET_KEY : "";
  if (!CHECKS.SUPABASE_SECRET_KEY.test(secretKey)) problems.push("SUPABASE_SECRET_KEY");
  return problems.length > 0 || apiEnv === undefined
    ? null
    : { apiEnv, url, secretKey, urlIsLocal };
}

/** Reads and checks the forms settings. Problems are reported by NAME only, never with the value. */
export function readFormsConfig(env: Bindings): FormsConfigResult {
  const problems: string[] = [];
  const supabase = readSupabase(env, problems);
  const local = env.API_ENV === "local";

  // Demo hosts exist only on the dev deployment (ADR-0012) and locally.
  const suffix = env.DEMO_HOST_SUFFIX ?? "";
  if (
    suffix !== "" &&
    (env.API_ENV === "production" || !(HOSTNAME.test(suffix) || (local && suffix === "localhost")))
  ) {
    problems.push("DEMO_HOST_SUFFIX");
  }

  // Test mode accepts any token: only on a laptop, against the local stack.
  const testMode = env.TURNSTILE_TEST_MODE === "true";
  if (!["true", "false", "", undefined].includes(env.TURNSTILE_TEST_MODE)) {
    problems.push("TURNSTILE_TEST_MODE");
  } else if (testMode && !(local && supabase?.urlIsLocal === true)) {
    problems.push("TURNSTILE_TEST_MODE");
  }

  const ip = env.FORMS_IP_LIMIT;
  const site = env.FORMS_SITE_LIMIT;
  if (!isLimiter(ip)) problems.push("FORMS_IP_LIMIT");
  if (!isLimiter(site)) problems.push("FORMS_SITE_LIMIT");

  if (problems.length > 0 || supabase === null || !isLimiter(ip) || !isLimiter(site)) {
    return { ok: false, problems };
  }
  return {
    ok: true,
    config: {
      apiEnv: supabase.apiEnv,
      supabaseUrl: supabase.url,
      supabaseSecretKey: supabase.secretKey,
      demoHostSuffix: suffix === "" ? null : suffix,
      turnstileTestMode: testMode,
    },
    limiters: { ip, site },
  };
}

export type SecretResult = { ok: true; secret: string } | { ok: false; problem: string };

/**
 * The secret of a Turnstile widget group: TURNSTILE_SECRET_<GROUP>. A test secret is refused
 * outside test mode (it accepts any token), and only a test secret is used in test mode.
 */
export function turnstileSecret(env: Bindings, group: string, testMode: boolean): SecretResult {
  if (!GROUP.test(group) || group.length > 32) return { ok: false, problem: "turnstile_group" };
  const name = `TURNSTILE_SECRET_${group.toUpperCase()}` as const;
  const value = env[name];
  if (typeof value !== "string") return { ok: false, problem: name };
  const valid = testMode ? TURNSTILE_TEST_SECRET.test(value) : TURNSTILE_SECRET.test(value);
  return valid ? { ok: true, secret: value } : { ok: false, problem: name };
}

/**
 * The catalog-update dispatch is off on purpose while both GitHub App ids are empty (dev until
 * P1-11's catalog-update workflow; production until the launch gate, ADR-0013). Anything else
 * that fails readConfig is a misconfiguration and is logged.
 */
export function catalogUpdatesDisabled(env: Bindings): boolean {
  const empty = (value: unknown) => value === undefined || value === "";
  return empty(env.GITHUB_APP_CLIENT_ID) && empty(env.GITHUB_APP_INSTALLATION_ID);
}

// Email (P1-13) -----------------------------------------------------------------------------------

export type EmailConfig = {
  apiKey: string;
  /** `Al Ahillah <notifications@mail.alahillah.com>`: one agency sending domain (plan §21). */
  from: string;
  /** Where every test and demo notification goes, and, outside production, every notification. */
  testInbox: string;
  /** Who hears about dead notifications and bounced addresses. */
  staffAlertEmail: string;
  /** My Business, for the owner's link (`<url>/requests/<id>`); null leaves the button out. */
  portalUrl: string | null;
  /** Outside production every email goes to the test inbox, whatever its row says. */
  forceTestInbox: boolean;
  /** The bounce webhook's signing secret; null keeps the webhook closed (503). */
  webhookSecret: string | null;
};

export type EmailConfigResult =
  | { status: "disabled" }
  | { status: "invalid"; problems: string[] }
  | { status: "ready"; config: EmailConfig };

// Resend key format: `re_` and a token (the exact alphabet is unverified; research note section 7).
const RESEND_API_KEY = /^re_[A-Za-z0-9_-]{8,200}$/;
const RESEND_WEBHOOK_SECRET = /^whsec_[A-Za-z0-9+/=]{16,200}$/;
const EMAIL_ADDRESS =
  /^[^@\s<>"(),;:]{1,64}@[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;
/** A plain address: no display name, quotes, brackets or query (`a@x.com?body=` is refused). */
export function isEmailAddress(value: string): boolean {
  return EMAIL_ADDRESS.test(value);
}
/** A display name without characters that would need quoting, and an address. */
const FROM = /^([A-Za-z0-9][A-Za-z0-9 .'-]{0,63}) <([^<>\s]+)>$/;
const PORTAL_URL = /^https:\/\/[a-z0-9.-]+(:[0-9]{2,5})?$/;
const LOCAL_PORTAL_URL = /^http:\/\/(127\.0\.0\.1|localhost):[0-9]{2,5}$/;

/**
 * Email is off on purpose while RESEND_API_KEY is empty (no sending domain yet, or a laptop): rows
 * stay pending and nothing is logged. With a key, every other setting must be valid.
 */
export function readEmailConfig(env: Bindings): EmailConfigResult {
  const apiKey = env.RESEND_API_KEY ?? "";
  if (apiKey === "") return { status: "disabled" };
  const problems: string[] = [];
  if (!RESEND_API_KEY.test(apiKey)) problems.push("RESEND_API_KEY");

  const from = env.EMAIL_FROM ?? "";
  const fromAddress = FROM.exec(from)?.[2];
  if (fromAddress === undefined || !EMAIL_ADDRESS.test(fromAddress)) problems.push("EMAIL_FROM");
  const testInbox = env.TEST_INBOX ?? "";
  if (!EMAIL_ADDRESS.test(testInbox)) problems.push("TEST_INBOX");
  const staffAlertEmail = env.STAFF_ALERT_EMAIL ?? "";
  if (!EMAIL_ADDRESS.test(staffAlertEmail)) problems.push("STAFF_ALERT_EMAIL");

  const portal = env.PORTAL_URL ?? "";
  const local = env.API_ENV === "local";
  if (portal !== "" && !(PORTAL_URL.test(portal) || (local && LOCAL_PORTAL_URL.test(portal)))) {
    problems.push("PORTAL_URL");
  }
  const secret = env.RESEND_WEBHOOK_SECRET ?? "";
  if (secret !== "" && !RESEND_WEBHOOK_SECRET.test(secret)) problems.push("RESEND_WEBHOOK_SECRET");
  if (!API_ENVS.some((name) => name === env.API_ENV)) problems.push("API_ENV");

  if (problems.length > 0) return { status: "invalid", problems };
  return {
    status: "ready",
    config: {
      apiKey,
      from,
      testInbox,
      staffAlertEmail,
      portalUrl: portal === "" ? null : portal,
      forceTestInbox: env.API_ENV !== "production",
      webhookSecret: secret === "" ? null : secret,
    },
  };
}
