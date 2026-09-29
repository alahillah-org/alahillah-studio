# ADR-0002: Platform: GitHub + Supabase + Cloudflare

- **Status:** Accepted
- **Date:** 2026-09-29
- **Evidence:** research report §C, §E; Supabase and Cloudflare pricing and limits checked 2026-09-29 (plan §8)

## Context

Two developers, fewer than 30 sites in 12–24 months, UAE customers, and a preference for no server maintenance and low cost. Owners must edit their own services and products, so the database, authentication and per-company security are central.

## Options considered

1. **Payload CMS 3 on a VPS**: the research report's recommendation. It saves admin UI work but depends on Figma's stewardship and the server needs maintenance.
2. **Vercel + Supabase + Cloudflare**: a hosted studio; about $50–90/month.
3. **Cloudflare only (Workers + D1 + R2)**: about $5/month. But there are no built-in logins or per-user security, every permission check lives in our code, D1 has a 10 GB cap per database and no Middle East location, and it adds about 2–4 weeks of build time.
4. **GitHub + Supabase + Cloudflare with a local studio**: about $30/month.

## Decision

Option 4:

- **GitHub:** code and design files, plus Actions for builds.
- **Supabase Pro in Frankfurt:** PostgreSQL, Auth (email OTP, TOTP 2FA), Storage, row-level security on every table.
- **Cloudflare:** Workers, KV, R2, Cloudflare for SaaS custom hostnames and Turnstile.
- No Vercel, no VPS, no Payload.

## Consequences

- The database enforces tenant isolation (RLS), so RLS tests are mandatory.
- No Middle East database region. Data sits in the EU, so a PDPL transfer basis must be documented (plan §23).
- Supabase Free pauses after a week of inactivity, so production uses Pro.
- Portable: standard Postgres, static files and JSON in git.
