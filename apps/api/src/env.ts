// What the Worker receives from Cloudflare: vars (wrangler.jsonc), secrets (set by a human in the
// dashboard, so every one may be missing) and bindings. Declared here rather than taken from the
// generated `Env`, so the app and its tests (plain Node) share one type; index.ts checks that the
// generated one fits it.

/** The Rate Limiting binding's shape (worker-configuration.d.ts `RateLimit`). */
export type RateLimiter = { limit(options: { key: string }): Promise<{ success: boolean }> };

export type Bindings = {
  /** production (alahillah-api), development (alahillah-api-dev) or local (`wrangler dev`). */
  API_ENV?: string;
  SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
  /** dev only: demo hosts are `<slug>.<suffix>` (the preview domain), always in test mode. */
  DEMO_HOST_SUFFIX?: string;
  /** local only: Cloudflare's published test secrets (hostname "example.com", no action). */
  TURNSTILE_TEST_MODE?: string;
  FORMS_IP_LIMIT?: RateLimiter;
  FORMS_SITE_LIMIT?: RateLimiter;
  // The catalog-update dispatch (P0-05, ADR-0013).
  GITHUB_REPOSITORY?: string;
  GITHUB_WORKFLOW?: string;
  GITHUB_REF?: string;
  GITHUB_APP_CLIENT_ID?: string;
  GITHUB_APP_INSTALLATION_ID?: string;
  GITHUB_APP_PRIVATE_KEY?: string;
  /** One secret per Turnstile widget group: TURNSTILE_SECRET_PREVIEW, TURNSTILE_SECRET_PROD_01, … */
  [turnstileSecret: `TURNSTILE_SECRET_${string}`]: string | undefined;
};
