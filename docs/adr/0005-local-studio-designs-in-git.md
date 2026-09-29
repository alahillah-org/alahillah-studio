# ADR-0005: Local studio; site designs stored in git

- **Status:** Accepted
- **Date:** 2026-09-29

## Context

Only the two developers edit designs for now. We want version history, review and rollback without building admin screens or hosting the studio.

## Options considered

1. **A hosted studio with designs in the database**: needs auth, admin screens, hosting and patching.
2. **A local studio (localhost) writing JSON files in the repo**: git provides history, branches, review and demo builds on push.

## Decision

Option 2. The studio runs only on developer laptops and never ships. Staff sign in to Supabase for catalog data (publishable key + their own account + 2FA); no secret keys on laptops.

## Consequences

- Only developers can edit designs. A hosted studio is a Phase 3 option; the JSON format stays the same.
- Merge conflicts are avoided by one developer per site and one file per page.
