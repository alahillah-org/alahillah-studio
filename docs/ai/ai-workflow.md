# Building Al Ahillah Studio with Claude

This project is built with Claude Code by two developers. This guide explains how to work so the AI produces correct, research-based code and can't quietly break things.

## 1. How the guardrails fit together

| Layer               | What it does                                                          | Where                                   |
| ------------------- | --------------------------------------------------------------------- | --------------------------------------- |
| **Instructions**    | Project rules and architecture Claude reads every session             | `CLAUDE.md` (under 200 lines)           |
| **Path rules**      | Extra rules that load only when Claude works in that area             | `.claude/rules/*.md`                    |
| **Skills**          | Step-by-step workflows you trigger with `/name`                       | `.claude/skills/*/SKILL.md`             |
| **Agents**          | Specialists with their own context: researcher and three reviewers    | `.claude/agents/*.md`                   |
| **Permissions**     | What runs freely, what asks you, what is forbidden                    | `.claude/settings.json`                 |
| **Hooks**           | Hard enforcement that runs regardless of what Claude decides          | `.claude/hooks/`                        |
| **Lint, tests, CI** | Final gate: format, lint (incl. RTL rule), secrets scan, types, tests | `pnpm verify`, lefthook, GitHub Actions |
| **Docs**            | Plan, decisions, research, prompts                                    | `docs/`                                 |

Instructions guide Claude. Hooks, lint and CI **enforce** the rules that must never break:

- secrets are never read or written;
- migrations are append-only;
- generated files aren't hand-edited;
- no pushes to main;
- no `--no-verify`;
- RLS is never disabled;
- deploys only via CI;
- RTL logical classes only.

See `docs/research/2026-09-29-claude-code-setup.md` for the full enforcement map.

## 2. The feature loop

Every piece of work is a **prompt** in `docs/prompts/`. Work through them in the order of `docs/prompts/README.md`.

1. Pull `main` and start a new Claude Code session in the repo root (`claude`, or open the folder in the desktop app).
2. Run `/implement-feature docs/prompts/phase-0/P0-01-….md`.
3. Claude:
   1. loads the prompt and its references;
   2. checks dependencies;
   3. creates a branch;
   4. **researches** (researcher agent → `docs/research/` note);
   5. shows a **plan**.
4. **Read the plan and approve or correct it.** This is the single most important human step.
5. Claude builds in small steps with tests, runs `pnpm verify`, then runs the review agents and fixes the findings.
6. Review the summary and the diff yourself. Test the feature by hand in EN and AR.
7. Commit (ask Claude for a commit message, or commit yourself), push the branch, open a PR, and let the other developer review. Merge when CI is green.
8. Run `/clear`, or start a new session, before the next prompt. One prompt per session keeps context clean.

## 3. Choosing the model

Use the model picker (`/model` in the terminal, or the model menu in the desktop app).

| Work                                                                              | Model                                | Why                                            |
| --------------------------------------------------------------------------------- | ------------------------------------ | ---------------------------------------------- |
| Phase 0 spikes, database/RLS, security, publishing pipeline, architecture changes | **Opus** (latest, e.g. Opus 5.5)     | Deepest reasoning; mistakes here are expensive |
| Routine UI, sections, forms, content, tests, docs                                 | **Sonnet** (latest, e.g. Sonnet 5.5) | Fast and strong for well-specified work        |
| Quick questions, renames, small fixes                                             | Sonnet or Haiku                      | Cheap and fast                                 |

Each prompt lists a suggested model. Agents set their own: reviewers use Opus, the researcher and RTL reviewer use Sonnet.

## 4. Two developers, no collisions

- **One developer per prompt, one branch per prompt.** Claim a prompt by setting it 🟨 with your name in `docs/prompts/README.md` on `main`, via a tiny PR or by agreement.
- **One developer per customer site.** Never edit another person's `sites/<slug>/` files at the same time.
- Prompts in the same phase that don't depend on each other can run in parallel. Check the **Depends on** column.
- To run two Claude sessions on one machine, use git worktrees, which give each session its own folder and branch.

## 5. Your review checklist (human)

Before approving a plan:

- [ ] It matches the prompt's goal and stays in scope
- [ ] Research is cited for every library API used
- [ ] Tests cover each acceptance criterion

Before merging:

- [ ] `pnpm verify` is green (CI too)
- [ ] You tried the feature in **English and Arabic**, on mobile and desktop widths
- [ ] Database changes have RLS tests. You understand every policy.
- [ ] No unexpected files changed (check `git diff --stat`)
- [ ] Docs updated (prompt status, research note, ADR if a decision changed)

## 6. When Claude goes wrong

- **Wrong direction mid-task:** press Esc to stop. Rewind to a checkpoint (Esc twice or `/rewind`), or `git restore` the files, then give a clearer instruction.
- **Repeats a mistake:** add a precise rule to `CLAUDE.md` or the matching `.claude/rules/*.md`, with a human reviewing the change. If it must never happen, ask for a hook.
- **Context getting long or confused:** run `/compact`, or `/clear` and restart the prompt from the plan.
- **Claims something works without proof:** ask for the exact command output. The Definition of Done requires evidence.
- **Suggests weakening a test, lint rule or policy:** refuse. Fix the root cause.

## 7. Maintaining the AI setup

- Keep `CLAUDE.md` short. Move area-specific guidance into `.claude/rules/`, and procedures into skills.
- Changes to `.claude/`, `CLAUDE.md`, CI workflows, lint config and `pnpm-workspace.yaml` always ask a human first (hooks enforce this). Review them like code.
- Every few weeks, run `/doctor prompt-audit` to find outdated or conflicting instructions.
- After each phase, update `docs/prompts/README.md` and the plan with what you learned.
- MCP servers: see `docs/ai/mcp.md`.
