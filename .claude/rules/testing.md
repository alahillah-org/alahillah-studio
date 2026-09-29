---
paths:
  - "**/*.test.ts"
  - "**/*.test.tsx"
  - "**/*.test.js"
  - "**/e2e/**"
  - "supabase/tests/**"
---

# Tests

- Test behavior, not implementation. Assert real outcomes (text, state, rows, HTTP status), not just "renders".
- Never delete, skip (`.skip`, `.only`) or weaken an existing test to make a change pass. If a test is wrong, explain why in the summary.
- A bug fix starts with a failing regression test.
- UI flows: Playwright in **EN and AR** at 360px and 1280px. Assert `html[lang][dir]` and no horizontal overflow. Screenshot baselines are generated in the pinned Docker image, never on a laptop.
- Database: pgTAP tests cover each policy for anon, owner A vs company B, and staff with and without `aal2`.
- Tests must be deterministic: fixed dates (Asia/Dubai), seeded data, no real network calls to third parties (mock Resend, Turnstile and DeepL).
