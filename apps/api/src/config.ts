// Configuration of the catalog-update cron, from Worker vars (wrangler.jsonc) and secrets (set by a
// human in the Cloudflare dashboard). Problems are reported by NAME only, never with the value.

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
