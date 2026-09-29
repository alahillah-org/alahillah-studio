# P2-07 · Visual regression and security rebuilds

| Field           | Value                                 |
| --------------- | ------------------------------------- |
| Phase           | 2                                     |
| Depends on      | P1-16                                 |
| Suggested model | Opus                                  |
| Size            | M                                     |
| Plan references | §13.3, §18.1, §18.3, §25              |
| ADRs            | ADR-0003, ADR-0009                    |
| Reviewers       | code-reviewer, security-reviewer (CI) |

## Goal

Engine changes can never silently change a customer's live website. When a security fix must reach live sites, rebuilds are screenshot-checked and promoted only if they're clean or a human approves them.

## Research first

- [ ] Playwright screenshot comparison at scale: sharding, masking dynamic areas (maps, carousels), thresholds, diff reports as artifacts. Estimated CI minutes for 30 sites × pages × 4 projects.
- [ ] Storing baseline screenshots per live release (in R2 alongside the release) vs in git.

## Requirements

### Must

- At publish time (P1-11), store screenshots of every page × EN/AR × 360/1280 with the release in R2 as the release baseline.
- `regression.yml`: on PRs that change `packages/sections`, `packages/engine` or `apps/site-renderer`:
  1. render each live site's `_snapshot.json` with the PR's engine;
  2. screenshot;
  3. compare with that release's baseline;
  4. report diffs per site as a PR comment and artifact.
     This is a **required check** when diffs exist, unless a human approves (a label or review).
- `rebuild.yml` (manual; inputs: sites or "all live", reason):
  1. rebuild from each live snapshot with the current engine;
  2. compare screenshots;
  3. auto-promote identical ones;
  4. hold the others for approval with the diff report;
  5. record `kind = security_rebuild`.
- Masks for known dynamic regions. The threshold is documented.

### Must not

- Never promote a rebuild with visual differences without explicit approval.

## Acceptance criteria

1. An intentional section change used by a live test site fails the regression check with a clear diff. Reverting it makes the check pass.
2. A rebuild of 3 test sites with no visual change auto-promotes. One with a change waits for approval.
3. CI minutes per regression run are documented, with a plan if the numbers grow.
