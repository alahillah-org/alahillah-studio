# ADR-0011: Stay on GitHub Free until launch; branch protection is enforced from launch

- **Status:** Accepted
- **Date:** 2026-09-29
- **Deciders:** Muhammad Basith
- **Evidence:** [`docs/research/2026-09-29-p0-00-github.md`](../research/2026-09-29-p0-00-github.md) (plan availability table, environments, ruleset design)

## Context

Plan §12 and §23 say `main` is protected: a pull request is required, CI must pass, and force-push is blocked. Prompt P0-00 asks for the same, plus GitHub environments with required reviewers.

The repository `alahillah-org/alahillah-studio` is private, and the organization was created on 2026-09-29, so it is on **GitHub Free**. On Free, a **private** repository gets no branch protection, no rulesets, no required status checks and no environments (GitHub docs, quoted in the research note). GitHub Team costs $4 per user per month (about $8/month for two seats; the price is stated for the first 12 months and the renewal price is not confirmed). Even on Team, environment **required reviewers** exist only for public repositories; private ones need Enterprise Cloud.

Until the first customer site is live, the repository holds no customer data and no production secret.

## Options considered

1. **Upgrade to GitHub Team now.** About $8/month. Enforces the plan from day one. Costs money during a phase with no customers.
2. **Make the repository public.** Free and everything works. It exposes the plan, templates and `sites/` design JSON, and prospect demos will add customer material to `sites/`.
3. **Stay on Free until launch, with compensating controls.** No cost. Protection is by convention, not enforced by GitHub.

## Decision

Option 3. Until the launch gate below:

- The organization stays on GitHub Free and the repository stays private.
- `main` is protected **by convention**:
  - work happens on branches and merges through pull requests;
  - the other developer reviews every pull request, and always reviews `packages/*` and `supabase/*`;
  - `validate` runs on every pull request, and nobody merges on red;
  - the Claude Code guard hook denies `git push` commands that name `main` or `master`, and commits made on `main`; a bare `git push` from a local `main` is only an "ask". `pnpm verify` runs before every push. None of this stops a person who pushes to `main` on purpose.
- **No production secret is stored in GitHub.** Development and spike credentials (the dev Supabase project, the dev Cloudflare account, ADR-0012) may be stored as repository secrets, scoped to development resources only. Every such secret has `DEV` in its name. Workflows that run on `pull_request` stay secret-free (`validate` already is).
- The ruleset (`docs/runbooks/ruleset-main.json`) and the `gh` commands are prepared and reviewed, ready to apply.

**Launch gate.** It applies at the first of these events: a customer site goes live, or a production Cloudflare or Supabase secret would have to be stored in GitHub. Expect the second to happen first: at the first production deploy from CI (P1-05 if it deploys the production API Worker, otherwise P1-11). Demos and migrations use the development account and project (ADR-0012) and do not trigger the gate. At the gate:

1. Upgrade the organization to GitHub Team. Making the repository public is a last resort and needs a full-history secret scan, a review of `sites/` for personal data, and its own ADR first.
2. Apply the ruleset and check it with `gh api repos/alahillah-org/alahillah-studio/rules/branches/main`.
3. Create the `production` environment with a deployment branch policy of `main` only, and store production secrets there. Check that `gh secret list` shows only `DEV` names at repository level.
4. Record the result in the runbook (section 7) and in a new ADR. Because required reviewers are unavailable on Team for private repositories, that ADR accepts "one approval on the pull request, no second approval per publish run".

## Consequences

- P0-00 acceptance criterion 2 (protection shown by `gh api`) is **deferred to the launch gate**. P0-00 is ✅ Done when criteria 1 and 3–6 have evidence and criterion 2 is tracked by the gate in the runbook. Later prompts may then start.
- Until the gate, nothing technically stops a direct push, a force-push or a merge with failing CI. The risk is accepted for two trusted developers and no customer data.
- Repository secrets are readable by any workflow on any branch by anyone with write access. This is acceptable only because the credentials involved are development-only.
- Later prompts still assume GitHub environments or approvals and must read this ADR before they start: P0-03 (environment secrets), P0-04 (a Cloudflare write token from the local environment), P1-04 (production migrations with approval), P1-11 (environment approval for publish) and P1-16 (launch readiness must check the gate). Their unmet assumptions are tracked in the P0-00 prompt under Follow-ups.
- After the gate, `publish` has no required reviewers on Team, so any maintainer's GitHub CLI login can dispatch it on `main`. The new ADR at the gate accepts this explicitly.
- GitHub Team adds about $8/month at the gate, so the plan's launch total is about $38/month.
- The plan (§8, §12, §23) says the rule is enforced by GitHub from launch, and by convention before.
