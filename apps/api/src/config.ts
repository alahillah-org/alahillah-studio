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
