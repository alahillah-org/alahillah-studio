---
paths:
  - "apps/api/**"
  - "apps/router/**"
---

# Cloudflare Workers (api, router)

- Research Workers APIs against developers.cloudflare.com or the Cloudflare-docs MCP. Bindings are declared in `wrangler.jsonc`; run `pnpm --filter <app> types` after changing it (never hand-edit `worker-configuration.d.ts`).
- Secrets are set with `wrangler secret put` or in the Cloudflare dashboard, never in `wrangler.jsonc`, code or git. Local development uses `.dev.vars`, which Claude never reads or writes. Document names in `.dev.vars.example`.
- Deployment happens only through GitHub Actions.
- **api:**
  - validate every input with Zod;
  - check `Origin` against the site's registered hostnames;
  - verify Turnstile server-side;
  - rate-limit;
  - return generic errors, and never leak stack traces or SQL;
  - demo hostnames are forced into test mode;
  - multi-row writes go through a single Supabase function (`submit_request`).
- **router:**
  - read-only;
  - hostname → KV → R2 key under `sites/<slug>/<release>/`;
  - never serve outside that prefix (path traversal);
  - cache keys include the release;
  - add security headers;
  - demo responses send `X-Robots-Tag: noindex, nofollow`, with expiry and optional password.
- Keep Workers small and dependency-light. Test with Vitest (Workers pool if needed; research the current recommended setup first).
