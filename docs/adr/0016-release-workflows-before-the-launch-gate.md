# ADR-0016: Release workflows before the launch gate

- **Status:** Accepted
- **Date:** 2026-10-11
- **Deciders:** Muhammad Basith (decisions delegated to Claude in the P1-11 session: "choose the best option")
- **Evidence:** [P1-11 research note](../research/2026-10-11-P1-11-release-workflows.md), [P0-03](../research/2026-10-01-P0-03-static-release-pipeline.md), [P0-05](../research/2026-10-01-P0-05-owner-change-loop.md), [P0-06 findings](../research/2026-10-04-P0-06-phase-0-findings.md) section 5

## Context

P1-11 builds the `demo`, `publish`, `rollback` and `catalog-update` workflows (plan §18). Several forces meet:

- ADR-0011: no production secret in GitHub, and no environments or required reviewers, until the launch gate. Required reviewers stay unavailable for private repositories on GitHub Team too.
- ADR-0012: demos run in the development account and read development data.
- P0-03 security review M2: build code (and the decoding of photos that owners uploaded) must never run on a runner that holds a secret.
- P0-03 probe: an R2 token that can write a release can also delete it.
- P1-05: publish must copy the site's Turnstile widget group into `sites.turnstile_group`, but `site.json` had no field for it, and the build needs that group's public site key.
- Open since P0-00: which Supabase project a demo reads, and when demo forms may run.

## Options considered

1. **Publish target.**
   - A: start the launch gate now (GitHub Team, production secrets and buckets during P1-11).
   - B: a `target` input on publish, rollback and catalog-update. `dev` runs end to end in the development account and project. `production` exists but fails closed until the gate, the same pattern as `deploy-api` and `migrate`. **Chosen (decided by the user).**
2. **Demo data.**
   - The dev project. This is the only option that keeps production secrets out of branch workflows, and it matches ADR-0012.
   - A read-only path into production. It would put a production credential in a workflow that any branch can edit. **Rejected.**
3. **Demo forms.**
   - Always off.
   - On only when the repository variable `DEMO_FORMS_ENABLED` is `true`. That variable is set only after `workers.md` §3.1 step 0 is recorded. **Chosen:** the wiring is complete and tested, and the default is safe.
4. **Turnstile group.**
   - Set by hand in SQL. A forgotten step makes a live site's forms answer 503.
   - **Chosen:** an optional `domains.turnstileGroup` in `site.json`. The build needs the group at build time anyway (its site key goes into the pages). Publish mirrors it in the same update as mode, hostnames and modules. The value is reviewed in git like the rest of the design.
5. **R2 bucket lock on `sites/`.**
   - None.
   - Indefinite. This blocks erasure of a customer's data (PDPL) and any cleanup.
   - **Chosen:** an Age rule. 90 days in production, applied when `alahillah-sites` is created at the gate; 7 days on `alahillah-sites-dev` now, to prove that the tooling works under a lock. A lock blocks overwrite and delete. The researcher suggested 30 days; 90 covers a longer incident window, and erasure still completes within 90 days. Releases older than the lock are protected by the per-file SHA-256 manifest in each completion marker: rollback refuses to report success unless the router serves those exact bytes.

## Decision

- **Three jobs per release:**
  - `prepare` runs only trusted tooling and holds the Supabase and R2 keys. It reads the catalog, downloads the photo originals and pulls the image cache.
  - `build` holds no secret and no token. It makes the snapshot, the image variants and the export, and takes the screenshots.
  - `publish` holds the R2, KV and Supabase keys. It checks the build again, uploads, switches, checks what is served and records the release.

  Production publish adds a `tag` job with `contents: write`. The composite action `.github/actions/build-site` holds the build steps.

- **Targets:**
  - `dev` is the development account (`alahillah-sites-dev`, `alahillah-routes-dev`) and the dev project.
  - Demos are served at `<slug>.a-hillah.com`. A dev publish is served at `live-<slug>.a-hillah.com`; site slugs may not start with `live-`.
  - `production` stops at its first check until the launch gate. At the gate, the `publish` jobs gain `environment: production` (deployment branch `main`), and the production secrets live there. The proposed names are in the secrets inventory.
- **Approval:**
  - Before the gate: the actor check by user id (the two developers; the catalog-dispatch App's bot only for `catalog-update`), `refs/heads/main` only, a required approval note stored with the release, and pull-request review of what reaches `main`.
  - After the gate: the `production` environment's branch policy. Per ADR-0011 there is no second approval per run on Team.
- **Concurrency:** one group per site, `site-<slug>`, shared by all four workflows, with `queue: max`. A catalog update can never silently replace a pending publish.
- **Records:**
  - The `site_releases` row carries the kind, the approval note, the actor, the engine version, the `section@_v` manifest and (production) a publish number.
  - Every publish, rollback, catalog update and failure is an event in `private.site_release_events`.
  - The git tag is `site/<slug>/v<N>` for production and `site/<slug>-dev/v<N>` for dev rehearsals.
- **Image cache:** each account's bucket holds its own cache (`image-cache/<spec>/<sha256>/`). Demo builds run branch code, but they can only write the dev cache, so they can never poison what production builds read.

- **Review outcomes (2026-10-11):**
  - Hosts:
    - publish checks that no other site owns a planned hostname (`release_hostname_conflicts`) before any switch;
    - `pointer.ts` refuses to overwrite another site's pointer;
    - catalog updates plan their hosts again from the live commit instead of trusting an artifact.
  - Secrets:
    - secrets are chosen per target with no fallback;
    - the build job holds no token and doesn't save the pnpm cache;
    - the `tag` job installs nothing.
  - Failures:
    - a failed catalog update opens or updates one issue per site;
    - a rollback to an older catalog leaves the site pending, so the owner's edits are rebuilt.

## Consequences

- Acceptance criterion 2's "environment approval" can only be shown at the launch gate. The runbook records this as a gate step.
- The first catalog update of a site needs a live commit that was published by the new `publish`. Older live commits lack the build interface.
- A site whose `site.json` names another company than the database is refused (`release_read` returns the company id).
- Follow-ups:
  - P1-12: the router's CSP and version skew, plus DXB timing.
  - At the gate: create the production bucket with its lock, the KV namespace and the tokens, and add `environment: production`.
  - P2-07: regression and rebuild workflows reuse `build-site`.
