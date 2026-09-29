# ADR-0009: Section versioning policy

- **Status:** Accepted
- **Date:** 2026-09-29
- **Evidence:** research report §D; Shopify theme update rules; WordPress block deprecations; Puck `transformProps`

## Decision

Each section instance stores `type` and `_v`. Changes are classified as follows:

| Change                               | Rule                                                                                                                         |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Patch (bug or security fix)          | Edit in place; visual regression must show no diff, or an approved one                                                       |
| Minor (new optional prop or variant) | Defaults reproduce the old look                                                                                              |
| Major, structural                    | Bump `_v`, add a pure upgrade function N→N+1 with tests                                                                      |
| Major, visual                        | New component `NameV2` beside `Name`; v1 keeps rendering and is hidden from the palette; per-site explicit "Upgrade section" |

Load pipeline: Puck `migrate()` → file upgrades → section upgrades → Zod validation → render. Published snapshots are upgraded in memory only.

## Consequences

- Old render code stays in the repo as long as any site uses it.
- The visual regression gate (P1-16, P2-07) is required before engine changes reach live sites through rebuilds.
