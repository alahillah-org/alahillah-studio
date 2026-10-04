# Al Ahillah Website Studio

Template-based, bilingual (English/Arabic) business websites for UAE companies:

- **Studio**, a local-only app where our developers build sites by cloning templates and editing sections visually.
- **My Business portal**, where business owners manage their requests, services and products.
- **Publishing pipeline**, which turns each approved version into an immutable static site served by Cloudflare.

Full specification: [docs/plan/technical-plan.md](docs/plan/technical-plan.md).

## Architecture at a glance

| Part                          | Where it runs         | Folder                 |
| ----------------------------- | --------------------- | ---------------------- |
| Studio (Next.js + Puck)       | Developer laptop only | `apps/studio`          |
| Site renderer (static export) | GitHub Actions        | `apps/site-renderer`   |
| Site router                   | Cloudflare Worker     | `apps/router`          |
| API (forms, translate, cron)  | Cloudflare Worker     | `apps/api`             |
| My Business portal            | Cloudflare (static)   | `apps/portal`          |
| Business data, logins, photos | Supabase (Frankfurt)  | `supabase/`            |
| Site designs and templates    | GitHub                | `sites/`, `templates/` |

## Getting started

Prerequisites: macOS or Linux, git, and [nvm](https://github.com/nvm-sh/nvm).

```bash
nvm install     # installs Node 24.21.0 from .nvmrc
corepack enable # provides pnpm 12.6.0 from package.json
pnpm install    # installs dependencies and git hooks
pnpm verify     # format, lint, secrets scan, typecheck, tests
pnpm studio     # http://127.0.0.1:3100
```

Environment files: copy each `.env.example` / `.dev.vars.example` to `.env.local` / `.dev.vars` and fill in values from the password manager. Never commit them.

## Useful commands

| Command                                      | What it does                                                                                                                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm verify`                                | The fast checks CI runs in `validate`. Must pass before a task is done                                                                                                          |
| `pnpm e2e` / `pnpm e2e:update`               | Browser tests in EN and AR at 360 and 1280 px in the pinned Playwright image (needs Docker); `e2e:update` rewrites screenshot baselines. See [docs/testing.md](docs/testing.md) |
| `pnpm db:start`, then `pnpm db:test`         | Database tests against the local Supabase stack (needs Docker). See [docs/testing.md](docs/testing.md)                                                                          |
| `pnpm test` / `pnpm typecheck` / `pnpm lint` | Individual checks                                                                                                                                                               |
| `pnpm --filter @alahillah/<app> dev`         | Run one app                                                                                                                                                                     |
| `pnpm build`                                 | Build all apps. The site renderer needs a snapshot: `SITE_SNAPSHOT_PATH=<file> pnpm build`, or `pnpm --filter @alahillah/site-renderer build:sample`                            |

## Building with Claude

This project is built with Claude Code. Before starting any work, read [docs/ai/ai-workflow.md](docs/ai/ai-workflow.md).

- Features are implemented from prompts in [docs/prompts/](docs/prompts/README.md): `/implement-feature docs/prompts/phase-0/P0-01-….md`
- Project rules for the AI: [CLAUDE.md](CLAUDE.md) and `.claude/rules/`
- Guardrails enforced by hooks: `.claude/hooks/`
- Review agents: `.claude/agents/`

## Repository layout

```text
apps/        studio, site-renderer, router, api, portal
packages/    sections, engine, modules, data, i18n, ui, notifications, config
supabase/    migrations (append-only) and database tests
templates/   template designs (+ catalog seeds)
sites/       customer site designs
docs/        plan, ADRs, research, prompts, AI workflow
scripts/     repo scripts (secret scan, …)
```
