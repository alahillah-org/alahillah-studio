# ADR-0003: Immutable static release per published version

- **Status:** Accepted. Confirmed by P0-03 (2026-10-01): write-once releases, rollback in about a second where the switch is made; see the P0-06 findings
- **Date:** 2026-09-29
- **Evidence:** research report §E; `docs/research/notes/rendering_publishing_domains_hosting.md`

## Context

Sites must be fast in the UAE, frozen after delivery and instantly roll-backable. Next.js server CVEs (December 2025 through September 2026) must not reach customer domains.

## Options considered

1. **One multi-tenant dynamic Next.js server**: faster to build, but every customer domain is exposed to server CVEs and "frozen" depends only on discipline.
2. **Static export per version, served by a Cloudflare Worker from R2**, with rollback as a pointer switch.
3. **Astro as the static renderer**: a second toolchain.

## Decision

Option 2. GitHub Actions builds each demo or production version with Next.js `output: "export"` into write-once `sites/<slug>/<release>/` folders in R2. The router Worker maps hostname → release through KV. Rollback switches the KV pointer.

## Consequences

- No server, secrets or Supabase keys on customer domains. Forms post to the `api` Worker.
- Owner catalog edits trigger a rebuild using the **live design version** (ADR-0006).
- Build time and Actions minutes must be measured (P0-03, P0-05).
