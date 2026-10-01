# Working together (two developers)

Date: 2026-09-30. Applies to Phase 0 and Phase 1. Source of truth for prompt order and status is `docs/prompts/README.md`; this page is how we split the work **and** stay one team.

| Role                               | Person          | GitHub           | Focus                                                             | Plan                                       |
| ---------------------------------- | --------------- | ---------------- | ----------------------------------------------------------------- | ------------------------------------------ |
| Developer A: **data and platform** | Muhammad Basith | `alahillah`      | Supabase, RLS, API Worker, CI, email, release workflows, portal   | [plan-developer-a.md](plan-developer-a.md) |
| Developer B: **design and studio** | May Phoo Wai    | `MayPhoo-GitHub` | Puck studio, sections, engine, i18n/RTL, site renderer, templates | [plan-developer-b.md](plan-developer-b.md) |

Each person **leads** a track. Nobody owns an area alone: every piece of work is reviewed, run locally and understood by the other developer, so either of us can fix any part of the system.

## 1. Rhythm

| When                     | What                                                                                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Daily, 15 min**        | Sync: what I finished, what I start today, what I need from you. Update the Status/Owner columns in `docs/prompts/README.md` if something moved.  |
| **Plan approval**        | When Claude shows the plan for a prompt, share it with the other developer before approving if it touches a shared contract (section 3).          |
| **Same-day review**      | Every PR is reviewed by the other developer, ideally the same day. The reviewer checks out the branch and runs it (EN and AR), not just reads it. |
| **End of each prompt**   | 20-min demo: the author shows the result; the other developer runs it on their own laptop.                                                        |
| **Weekly, 45 min (Thu)** | Look at the roadmap together: what's blocked, what's next, re-balance work. Record decisions as ADRs.                                             |
| **Joint prompts**        | P0-06 and P1-16 are done together at one screen (pair programming), swapping driver every ~45 min.                                                |

## 2. Pairing sessions

Pair (one screen, one Claude session, swap driver) whenever:

- a prompt defines something the other track consumes (section 3);
- anything touches RLS policies, secrets, CI or publishing, so both developers understand every policy;
- someone has been stuck for more than half a day;
- the joint prompts P0-06 and P1-16.

## 3. Shared contracts: agree together before building

These are the seams between the two tracks. The lead writes the first draft; both approve it before code depends on it.

| Contract                                               | Draft by | Consumed by | First needed in  |
| ------------------------------------------------------ | -------- | ----------- | ---------------- |
| Bilingual text shape `{ en, ar }` and editing approach | B        | A           | P0-01 → ADR-0010 |
| Tables, roles and RLS conventions                      | A        | B           | P0-02 → P1-04    |
| Site snapshot format and R2/KV release layout          | A        | B           | P0-03 → P0-04    |
| Design-file schema and module registry (`engine`)      | B        | A           | P1-02            |
| `@alahillah/data` package API and generated types      | A        | B           | P1-04            |
| Forms/translate API (request and response shapes)      | A        | B           | P1-05 → P1-10    |
| Build output → release workflow inputs                 | B        | A           | P1-10 → P1-11    |
| Catalog editor components shared by studio and portal  | B        | A           | P1-08 → P1-14    |

## 4. Avoiding collisions

- One branch and one Claude session per prompt, named `<developer>/<prompt-id>`: `may/p0-01`, `basith/p0-02`. Delete the branch after its PR merges.
- Claim a prompt (🟨 + name) before starting; tell the other developer in the daily sync.
- **Shared hot files:** `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `turbo.json`, `docs/prompts/README.md`, `packages/i18n`, `packages/config`. Say it in chat before changing them, keep those changes small, and rebase on `main` often.
- Never push to `main`; until the launch gate this is a convention, not enforced (ADR-0011).
- If you both need Claude on one laptop, use git worktrees.

## 5. Phase 0 at a glance (≈ 1–16 October 2026, estimate)

```text
            Sep 30-Oct 1             Oct 1-2        Oct 5-9                   Oct 12-14          Oct 15-16
Dev A   P0-02 Supabase ✅ ──── P0-00 close ─┬─ P0-03 release pipeline ──── P0-05 owner loop ──┐
(Basith)                       (together)   │      (May pairs)                                ├─ P0-06 together
Dev B   P0-01 Puck + Arabic ── P0-00 close ─┴─ finish P0-01, pair P0-03 ── P0-04 domains ─────┘
(May)
```

Split changed on 2026-10-01: Basith owns P0-03 and P0-05, May owns P0-01 and P0-04. P0-03 is the critical path (P0-04 and P0-05 both need it), and P0-03 needs P0-00 ✅.

## 6. Phase 1 handoffs

The Phase 1 tracks are interleaved: most prompts need something from the other track.

| Waits                                         | For                                       |
| --------------------------------------------- | ----------------------------------------- |
| B: P1-03 i18n/UI kit                          | A: P1-01 CI and test infrastructure       |
| B: P1-07 studio shell                         | A: P1-04 schema                           |
| B: P1-08 catalog editors, P1-10 site renderer | A: P1-05 API Worker                       |
| A: P1-11 release workflows                    | B: P1-10 site renderer                    |
| A: P1-14 portal                               | B: P1-08 catalog editors, A: P1-11, P1-13 |

When one of us is waiting, that person pairs on the blocking prompt instead of starting something unrelated.
