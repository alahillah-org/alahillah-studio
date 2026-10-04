# ADR-0013: The api Worker starts catalog-update with workflow_dispatch, as a GitHub App

- **Status:** Accepted. Confirmed by the P0-05 runs (2026-10-03): the deployed Worker minted App tokens and dispatched 9 times on Workers Free
- **Date:** 2026-10-02
- **Deciders:** Muhammad Basith
- **Evidence:** [`docs/research/2026-10-01-P0-05-owner-change-loop.md`](../research/2026-10-01-P0-05-owner-change-loop.md) sections 3 and 4; [secrets inventory](../runbooks/secrets-inventory.md) section 3 (the open choice this closes)

## Context

ADR-0006 and plan §18.4 say a cron in the `api` Worker starts the `catalog-update` workflow when an owner's changes have settled. That needs a GitHub trigger and a credential in the Worker. The secrets inventory left the credential open ("P0-05 must choose before P1-05 stores any dispatch credential") and planned a personal token only for the spike.

Facts that decide it (research note section 3):

- `workflow_dispatch` needs **Actions: write**, takes typed inputs, can target a branch, and (API version `2026-03-10`) returns the run id. `repository_dispatch` needs **Contents: write**, which can push code (no branch protection on GitHub Free, ADR-0011), and only runs on `main`.
- Actions: write has the same powers whoever holds it: dispatch any workflow on any ref, cancel, re-run and delete runs, disable workflows.
- A fine-grained personal token belongs to a person, runs show that person as the actor, it stops working when they leave, and it shares their rate limit.
- A scheduled GitHub workflow polling Supabase needs no credential, but runs at most every 5 minutes with documented delays, and costs at least 8,640 billed minutes a month (2,000 are free).

## Options considered

1. **Fine-grained personal token, Actions: write on this repository.** Least setup. Indistinguishable from its owner, so workflows cannot refuse it; tied to one person; up to a year of validity.
2. **GitHub App owned by the organization, Actions: write on this repository only.** The Worker signs a short JWT with the App's key and exchanges it for a one-hour installation token down-scoped to this repository and `actions: write`. A distinct `<app>[bot]` actor that workflows can require or refuse by user id. Costs: a private key that never expires (it must be guarded like a deploy token), about 30 lines of WebCrypto code, and a one-time PKCS#1 → PKCS#8 conversion.
3. **No credential in the Worker: a scheduled workflow polls Supabase.** Rejected on cost and latency (above).

## Decision

Option 2.

- The `api` Worker starts `catalog-update` with `POST /repos/{owner}/{repo}/actions/workflows/catalog-update.yml/dispatches` (API version `2026-03-10`), on `main` in production (the P0-05 spike: its branch), with inputs `site`, `commit` and `reason`.
- It authenticates as the organization's GitHub App, minting at most one installation token per cron tick, only when a site is due, down-scoped to this repository and `{"actions": "write"}`, and checking the answer's scope before use. Tokens are never stored or logged.
- Worker configuration: the App's client ID and installation ID are plain vars in `wrangler.jsonc`; its private key (PKCS#8) is the Worker secret `GITHUB_APP_PRIVATE_KEY`, set by a human in the dashboard. No personal token is created for this.
- `catalog-update` runs only for the App's bot user and the developers (by user id), only on the expected branch, and refuses a commit that is not the site's `live_commit_sha` or not on that branch. Every other workflow that holds secrets refuses the bot.
- A dispatch GitHub refuses for good (401, 404, 422) marks the site failed instead of retrying every minute.

## Consequences

- P1-05 adopts `apps/api/src/github.ts` and `catalog-updates.ts` and moves the dispatch to `main`; P1-11 keeps the actor and commit guards in the real `catalog-update` and makes `publish`, `rollback` and `rebuild` refuse the bot.
- The App key is as sensitive as the Workers deploy token that could redeploy `alahillah-api(-dev)` and read it: keep Workers Scripts Edit out of build workflows (the spike's `catalog-update` uses a KV-only token for the switch) and rotate the key if that token leaks. Production gets its own App or key at the launch gate (ADR-0011).
- The secrets inventory replaces `GITHUB_DISPATCH_TOKEN` with the App's key and IDs; the offboarding checklist no longer depends on whoever created a token.
- Runs started by the cron show `<app>[bot]` as the actor, so "who published" (plan §18.3) stays meaningful for human-run workflows.
