# P0-06: Phase 0 findings and go/no-go

Date: 2026-10-04 · Prompt: [P0-06](../prompts/phase-0/P0-06-phase-0-findings.md) · Status: **decided** by May Phoo Wai on 2026-10-04 (decisions in section 7); Muhammad Basith confirms by approving PR #20. The section 6 updates are made.

Inputs: the research notes of [P0-00 GitHub](2026-09-29-p0-00-github.md), [P0-00 Supabase/Resend/DeepL](2026-09-29-p0-00-supabase-resend-deepl.md), [P0-00 Cloudflare](2026-09-29-p0-00-cloudflare.md), [P0-01](2026-09-30-P0-01-puck-arabic-editing.md), [P0-02](2026-09-30-P0-02-supabase-security.md), [P0-03](2026-10-01-P0-03-static-release-pipeline.md), [P0-04](2026-10-01-P0-04-domains.md), [P0-05](2026-10-01-P0-05-owner-change-loop.md), ADR-0010 to ADR-0013, and plan §27, §29 and Appendix A.

## Summary

- **No no-go.** Every architectural choice is **go**; the domain paths are **go, pending a live proof before P1-12**. The prompt's "stop and ask" is not triggered.
- **One prompt is not ✅:** P0-04 is ⏸ (the live domain proofs need test domains, a card on the dev Cloudflare account and a token). Starting P0-06 now records the domain paths as ⚠️ unverified (P0-06 prompt, "Open items carried from earlier spikes"). **Needs both developers' agreement** (decision D1).
- **Biggest numbers:** owner edit → live site **median 3 min 29 s** (max 4 min 8 s); a release builds in about 15 s and uploads in about 3 s; GitHub Actions use for 30 sites is about **800 of 2,000** free minutes a month at typical use, **~1,650 at heavy use**.
- **Biggest open items for Phase 1:** the live domain proofs (before P1-12), custom SMTP before owners sign in with codes (P1-13/P1-14), version skew after a release switch (P1-12), the Arabic phone-number bidi fix before rich text ships (P1-06), and rate limiting the demo unlock before real customer demos.

## 1. Risks and results

Legend: ✅ evidence supports the plan · ⚠️ supported with conditions or partly unverified · ❌ evidence against the plan · — not in Phase 0's scope.

### 1.1 Plan §29 risks

| Risk                                           | Result             | Evidence                                                                                                                                                                                                             | Proposed decision                                                                                                                                                                                   |
| ---------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Building too much before selling               | —                  | Process, not a spike                                                                                                                                                                                                 | Keep Phase 1 scope fixed (plan §27)                                                                                                                                                                 |
| Puck is pre-1.0 with one lead maintainer       | ⚠️                 | Pinned 0.23.0, MIT, active (P0-01 §1); bus factor 2–3; one Puck bug found (inline rich text nested in an object loses edits, P0-01 §9)                                                                               | Keep Puck (ADR-0004 confirmed). Keep Puck code in `apps/studio` only; report the bug upstream                                                                                                       |
| Bilingual editing and RTL in Puck unproven     | ✅ with conditions | P0-01: approach B (projection) works for Arabic typing, rich text, reorder, widths and copy/paste; 20 unit tests; 7 Playwright tests; hand checks done                                                               | ADR-0010 accepted with 9 conditions. ⚠️ Phone numbers reverse inside Arabic rich text: fix before P1-06 ships rich text                                                                             |
| RLS mistakes leak data between companies       | ✅ (local)         | P0-02: 267 pgTAP tests, mutation checks catch bad policies, real-token HTTP tests; P0-05: 380 pgTAP tests; security review "safe to merge"                                                                           | Keep the model. ⚠️ Run the HTTP security tests once against the hosted dev project (hosted Storage, `lock_timeout`, MFA factor reads unverified)                                                    |
| Owners publish poor content or weak Arabic     | —                  | Not tested (portal spike only)                                                                                                                                                                                       | P1-14: warn when an Arabic field has no Arabic characters (P0-05 follow-up)                                                                                                                         |
| Many owner edits use many build minutes        | ⚠️                 | P0-05 §8.2: 1.7 billed minutes per rebuild; 30 sites ≈ 800 min/month typical, ≈ 1,650 heavy, of 2,000 free                                                                                                           | Keep the 2-minute debounce (D2). Monitor minutes monthly. Card on GitHub or GitHub Team (3,000 min) at the launch gate. Levers: drop the KV read-back from jobs, cache `node_modules`, per-site cap |
| Merge conflicts on design files                | —                  | Not tested                                                                                                                                                                                                           | Unchanged (one developer per site; stable JSON in P1-02)                                                                                                                                            |
| An engine change silently alters a frozen site | ✅                 | P0-05 AC4: a newer design on a branch was **not** published; the rebuild used `live_commit_sha`. P0-03: write-once release marker (`If-None-Match: *` refused)                                                       | Keep. ⚠️ The R2 token can delete releases (P0-03 probe): decide an R2 bucket lock for `sites/` in production (P1-11)                                                                                |
| Supabase or Cloudflare dependence              | —                  | Not tested; designs in git and static builds confirmed portable                                                                                                                                                      | Unchanged (nightly dump to R2 in P1-16)                                                                                                                                                             |
| Domain setup friction (apex, `.ae` registrars) | ⚠️                 | P0-04: both paths documented as supported (path B with a Worker origin on non-Enterprise plans); `.ae` nameserver changes look fine; **registrar apex → HTTPS forwarding unproven**; nothing tested on a real domain | Prefer path A (unchanged). Live proof before P1-12 (D1). Customer runbook ready (EN/AR, reviewed)                                                                                                   |
| Data stored outside the UAE (PDPL)             | —                  | Executive regulations status still disputed (P0-00)                                                                                                                                                                  | Unchanged. P1-12: Workers Logs `invocation_logs` off or sampled (P0-03)                                                                                                                             |
| Orders scope creep                             | —                  | Phase 3                                                                                                                                                                                                              | Unchanged                                                                                                                                                                                           |

### 1.2 Plan Appendix A facts

| Fact                                                           | Result   | Evidence                                                                              |
| -------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------- |
| Puck 0.23 RTL drag-and-drop and inline Arabic editing          | ✅       | P0-01 §9 (canvas reorder in RTL, inline Arabic in approach B)                         |
| End-to-end time from an owner edit to the live site            | ✅       | P0-05: median 3 min 29 s, max 4 min 8 s (5 runs)                                      |
| GitHub Actions minutes with frequent owner edits               | ⚠️       | P0-05 §8.2 (see 1.1)                                                                  |
| Supabase RLS + 2FA (`aal2`) + storage policies                 | ✅ local | P0-02 §10 (`aal2` enforced in RLS, visible to PostgREST and Storage)                  |
| Worker Custom Domains on customer zones; Worker as SaaS origin | ⚠️       | P0-04 §1–2: documented, not tried live                                                |
| DeepL API limits                                               | ✅       | API Free discontinued; P1-05 chooses Developer or Growth                              |
| Turnstile hostname limit                                       | ✅       | 10 hostnames, 20 widgets per account (Free)                                           |
| `.ae` registrar nameserver changes and apex forwarding         | ⚠️       | P0-04 §6: research only; human registrar checks pending                               |
| PDPL executive regulations                                     | ⚠️       | Sources still disagree                                                                |
| Plan limits (Supabase, Cloudflare, Resend, GitHub)             | ✅       | P0-00 notes; GitHub Free has no branch protection for private repositories (ADR-0011) |

### 1.3 Risks found during Phase 0

| Risk                                                                                                                                              | Found in              | Proposed decision                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A release switch is not instant everywhere: KV pointer caching (`cacheTtl` 30 s) plus propagation, up to ~60 s at other locations (52 s measured) | P0-03, P0-05          | Accept for static sites. P1-11: prove a switch by what the router serves, not by a KV read-back                                                                   |
| Version skew: HTML served just before a switch requests `_next/static` files of the old release                                                   | P0-03                 | P1-12: keep the previous release's `_next/static` reachable for a short time                                                                                      |
| Owners get a sign-in **link**, not a code, until custom SMTP is set (hosted templates can't be edited without it)                                 | P0-05 §8.4            | P1-13/P1-14 prerequisite: Resend SMTP on both Supabase projects, then remove the pasted-link fallback                                                             |
| Demo unlock has no rate limit (each guess costs a PBKDF2 run)                                                                                     | P0-04 security review | Before real customer demos: WAF rule or Rate Limiting binding, and generated long passwords. The CPU limit itself is fine (5/5 unlocks, 64–101 ms, no error 1102) |
| Shared test hostname: one spike's demo password broke another spike's rebuild                                                                     | P0-04/P0-05 incident  | P1-11: one hostname and concurrency group per site; remove `--drop-gate` from `catalog-update`                                                                    |
| Next.js 16.3.8 security release (server runtime; low exposure for static builds)                                                                  | P0-03                 | P1-10: bump `next`                                                                                                                                                |
| Arabic sidebar fields without `dir`; undo resets on language switch                                                                               | P0-01                 | P1-09: ADR-0010 conditions 4 and 6                                                                                                                                |

## 2. Measured numbers

| Measure                                   | Value                                                                                          | Source       |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------ |
| Owner edit → new name served              | median **3 min 29 s**, max **4 min 8 s**; ~60–70 % is the 2-minute debounce plus the cron tick | P0-05 §8.1   |
| Three edits within 2 minutes              | **one** rebuild                                                                                | P0-05 AC2    |
| `next build` of the sample site           | ~15 s                                                                                          | P0-03 §7     |
| Upload to R2 (45 files)                   | 3.1–3.3 s                                                                                      | P0-03 §7     |
| KV write → new release served             | < 1.3 s where written; 5–18 s elsewhere; up to ~60 s worst case                                | P0-03, P0-05 |
| Rollback                                  | 1.0–1.15 s where written; 5.3 s elsewhere                                                      | P0-03        |
| Billed Actions minutes                    | 1–2 per release or rollback; 1.7 per catalog rebuild on average                                | P0-03, P0-05 |
| Actions minutes for 30 sites              | ~800 / month typical; ~1,650 heavy (2,000 free)                                                | P0-05 §8.2   |
| RLS policy cost at 200,000 rows           | 35–40 ms full scan (set-returning membership helper; ~50× faster than a per-row function)      | P0-02        |
| Gap-free request numbers                  | 50 concurrent first calls → exactly 1..50; contiguous with 30 % rolled back                    | P0-02        |
| Demo unlock on Workers Free (PBKDF2 100k) | 5/5 OK, 64–101 ms, no CPU-limit error                                                          | P0-04        |
| **Certificate issuance time**             | **not measured** (P0-04 live proofs deferred)                                                  | —            |

## 3. Go/no-go per architectural choice

| Choice                                                                           | Proposed                                | Conditions                                                            |
| -------------------------------------------------------------------------------- | --------------------------------------- | --------------------------------------------------------------------- |
| Puck as the visual editor (ADR-0004), bilingual editing by projection (ADR-0010) | **Go**                                  | ADR-0010's 9 conditions; phone-number bidi fix before P1-06 rich text |
| Static releases per version (ADR-0003)                                           | **Go**                                  | Version-skew handling (P1-12); bucket-lock decision (P1-11)           |
| Supabase with RLS, owner/staff roles, `aal2` staff (ADR-0002)                    | **Go**                                  | Hosted run of the HTTP security tests; custom SMTP before owner codes |
| Domain paths A and B, demo preview domain (plan §19)                             | **Go, pending live proof before P1-12** | P0-04 Part 2; prefer path A                                           |
| Owner-change loop (plan §18.4, ADR-0013)                                         | **Go**                                  | Minutes monitoring; debounce decision (D2)                            |

## 4. Spike code: keep, replace or remove

All spike branches were merged to `main` with tests, so "merge or discard a branch" becomes a decision per code area. Nothing is discarded outright; spike-only parts are removed when their replacement lands.

| Code                                                                                                                                        | Proposed                                                                                                   | When                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `apps/studio/lib/bilingual` (project/merge + 20 tests)                                                                                      | **Keep** as the base for P1-09                                                                             | —                                                   |
| `apps/studio/app/spikes/puck-rtl/*`, its Playwright setup                                                                                   | Keep as reference; **remove** when P1-09 lands. P1-01 replaces the Playwright setup with the shared preset | P1-09, P1-01                                        |
| `supabase/migrations/*` (P0-02 and P0-05), pgTAP tests, conventions                                                                         | **Keep** (append-only; already applied to the dev project). P1-04 extends them                             | —                                                   |
| `apps/router/src/**` (P0-03 + P0-04 demo gate and redirects) and its tests                                                                  | **Keep** as the base for P1-12                                                                             | —                                                   |
| `apps/site-renderer` (layout, snapshot loader, publishing rules, export gate, services grid)                                                | **Keep** as the base for P1-10                                                                             | —                                                   |
| `apps/router/scripts/{upload-release.sh,pointer.ts,wait-for-release.ts,catalog-update.ts,domains.ts}`                                       | **Keep** for P1-11 / onboarding                                                                            | —                                                   |
| `apps/api/src/{github,catalog-updates,config}.ts`                                                                                           | **Keep** for P1-05                                                                                         | —                                                   |
| `apps/portal` spike page                                                                                                                    | Keep as reference; **replace** in P1-14                                                                    | P1-14                                               |
| Workflows `spike-release`, `spike-rollback`, `spike-deploy-router`, `spike-deploy-api`, `spike-dev-db`, `spike-demo-gate`, `catalog-update` | **Replace** with the real workflows, then remove                                                           | P1-11, P1-12 (`spike-demo-gate` after P0-04 Part 2) |
| Dev resources: `alahillah-api-dev` cron, the GitHub App key                                                                                 | Decide (D3)                                                                                                | Now                                                 |

## 5. Open items carried into Phase 1

| Phase 1 prompt              | From Phase 0                                                                                                                                                                                         |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1-01 CI                    | Shared Playwright preset (production build, not `next dev`; call `next` directly); build the portal and run `check:bundle` in `validate`                                                             |
| P1-02 Engine                | Don't bake ASCII-only page slugs into the schemas (P0-03); stable JSON                                                                                                                               |
| P1-04 Schema                | Fold in `sites` and `private.site_releases`; column-level select on `sites` for owners; length caps on catalog text; `activity_log` for catalog edits; P0-02 conventions                             |
| P1-05 API Worker            | Adopt the cron and GitHub App code; per-site build cap and failure alert; RPC helper into `@alahillah/data`; DeepL plan choice; Turnstile `hostname`/`action` checks                                 |
| P1-06 Sections              | Text props as `ReactNode`; **phone/email/AED auto-wrapping in Arabic rich text**                                                                                                                     |
| P1-09 Studio editor         | `lib/bilingual`, `CanvasDocument`, schema derived from the Puck config, `dir` on sidebar fields (ADR-0010)                                                                                           |
| P1-10 Renderer              | Approved Arabic font pair; EN/AR Playwright; SEO; `next` 16.3.8                                                                                                                                      |
| P1-11 Release workflows     | Build and publish in separate jobs; KV-only token; prove switches by what is served; one hostname per site; R2 bucket lock; KV expiry on demo pointers; keep a demo's gate on catalog updates (test) |
| P1-12 Router                | **P0-04 live proofs first**; CSP, HSTS, `X-Release` decision; version skew; Workers Logs and PDPL; demo unlock rate limit                                                                            |
| P1-13 / P1-14 Email, portal | **Custom SMTP (Resend) before owner codes**; Site URL; EN/AR Playwright; Arabic-character warning; fonts                                                                                             |

## 6. Updates to make once the decisions are agreed

- **ADRs:** status notes only (no decision changed): ADR-0002 (RLS model confirmed by P0-02/P0-05), ADR-0003 (confirmed by P0-03), ADR-0013 (confirmed by P0-05 runs). New ADR only if D2 changes the debounce.
- **Plan:** §18 (release timing as measured; switch proven by serving), §18.4 (owner-change latency and minutes), §19 (P0-04 §9 notes: two TXT records, delegated DCV, `*/*` route exclusions, expiry in code), §27/§28 (Phase 0 done), §29 (risks above), Appendix A (results column).
- **Phase 1 prompts:** add an "Inherited from Phase 0" section to each prompt in section 5.
- **`docs/prompts/README.md`:** P0-06 ✅; Phase 1 can start.

## 7. Decisions (2026-10-04)

| #   | Question                      | Decision                                                                                                                                                                                                                                   |
| --- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | Close Phase 0 with P0-04 ⏸?   | **Yes.** Domain paths are "go, pending live proof before P1-12"; P1-12 starts with the P0-04 live proofs                                                                                                                                   |
| D2  | Debounce                      | **Keep 2 minutes** (median ~3.5 min to live; ADR-0006 unchanged)                                                                                                                                                                           |
| D3  | `alahillah-api-dev` cron      | **Stopped until P1-05:** no schedule and blank `GITHUB_APP_*` vars in `apps/api/wrangler.jsonc` (takes effect at the next `spike-deploy-api` run). The free dev Supabase project may pause after 7 idle days; resume it from the dashboard |
| D4  | Spike code (section 4)        | **Accepted** as proposed                                                                                                                                                                                                                   |
| D5  | GitHub Actions payment method | **At the launch gate** (ADR-0011), or earlier if monthly minutes pass ~1,500                                                                                                                                                               |

Not done here: the prompt's `/doctor prompt-audit` check runs only in an interactive Claude Code terminal; run it there once this is merged.
