# P3-04 · Search service for large catalogs

| Field           | Value                            |
| --------------- | -------------------------------- |
| Phase           | 3                                |
| Depends on      | P2-02                            |
| Suggested model | Opus                             |
| Size            | M                                |
| Plan references | §24                              |
| Reviewers       | security-reviewer, code-reviewer |

## Goal

Catalogs with thousands of products stay fast: search and filtering move from a big browser-side index to a small search API, while product pages stay static.

## Research first

- [ ] Options:
  - Postgres full-text search in Supabase with Arabic configuration (check Arabic stemming support; unaccent/normalization), exposed through the api Worker;
  - Cloudflare D1 FTS5 per site;
  - a hosted search service (cost).
    Benchmark with a 10,000-product fixture.
- [ ] Caching search responses at the edge per site and release.

## Requirements

### Must

- The threshold at which a site switches from the client index to the API is set in the snapshot (for example > 2,000 products).
- A search endpoint in the api Worker: read-only, per-site scope derived from the Origin, rate-limited, cached per release, Arabic normalization matching P2-02.
- A progressive enhancement: the search section uses the API when configured and falls back gracefully.

## Acceptance criteria

1. 10,000-product fixture: p95 search latency < 300 ms from the UAE (measured). Relevant Arabic results (tests).
2. No cross-site data leakage (test). An ADR records the chosen engine.
