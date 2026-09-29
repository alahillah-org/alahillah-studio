# Claude Code setup for this repository

Date: 2026-09-29 · Sources: code.claude.com docs (memory, settings, permissions, hooks, skills, sub-agents), Supabase and Cloudflare MCP docs, Context7 README

## Summary

- **Instructions vs enforcement.** Per the official docs, CLAUDE.md is context, not enforced configuration: "To block an action regardless of what Claude decides, use a PreToolUse hook". So the critical rules are **both** written down (CLAUDE.md, rules) **and** enforced (permissions + hooks + lint + CI).
- **CLAUDE.md is kept under 200 lines**, because longer files reduce adherence. Area-specific guidance lives in `.claude/rules/*.md` with `paths:` frontmatter, which loads only when Claude reads matching files. Procedures live in skills, which load only when invoked.
- **Skills** (`.claude/skills/<name>/SKILL.md`) replace custom commands. Side-effect workflows use `disable-model-invocation: true`, so only a human starts them: `/implement-feature`, `/new-section`, `/db-migration`, `/adr`, `/write-prompt`. `/research` and `/verify` can also be used by Claude on its own.
- **Subagents** (`.claude/agents/*.md`) get their own context window, a tool allowlist and a model. Reviewers are read-only (Read, Grep, Glob, Bash). The researcher may write only research notes, which its instructions enforce.
- **MCP:**
  - Context7 (`https://mcp.context7.com/mcp`) and Cloudflare docs (`https://docs.mcp.cloudflare.com/mcp`) are enabled for current documentation.
  - The Supabase MCP (`https://mcp.supabase.com/mcp?project_ref=…&read_only=true&features=database,docs`) should be added **per developer, read-only, dev project only** once the project exists (see `docs/ai/mcp.md`).

## Enforcement map

| Rule                                              | CLAUDE.md / rules | Permission rules                             | Hook                                                                      | Lint / CI                              |
| ------------------------------------------------- | ----------------- | -------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------- |
| Never read or write secrets                       | ✅                | deny `Read(.env…)`                           | `protect-files`, `guard-bash` (all `.env`/`.dev.vars` except `*.example`) | `check-no-secrets` (lefthook + CI)     |
| Append-only migrations                            | ✅                | —                                            | `protect-files` (deny editing existing files)                             | —                                      |
| Generated files not hand-edited                   | ✅                | deny `Edit(pnpm-lock.yaml)`                  | `protect-files`                                                           | —                                      |
| Guardrail files need a human                      | —                 | ask `Edit(.claude/**)`, workflows, CLAUDE.md | `protect-files` (ask)                                                     | —                                      |
| No force-push or push to main; no commits on main | ✅                | deny force-push; ask push/commit             | `guard-bash`                                                              | branch protection (GitHub)             |
| No `--no-verify`                                  | ✅                | deny                                         | `guard-bash`                                                              | —                                      |
| No disabling RLS; no remote DB reset              | ✅                | deny linked reset                            | `guard-bash`                                                              | RLS tests (CI)                         |
| Deploys only via CI                               | ✅                | ask `wrangler deploy`, `supabase db push`    | `guard-bash` (ask)                                                        | —                                      |
| Deliberate dependencies                           | ✅                | ask `pnpm add`                               | `guard-bash` (ask + reminder)                                             | pnpm catalog, minimumReleaseAge        |
| RTL logical classes                               | ✅                | —                                            | `check-edited-file` (ESLint after each edit)                              | ESLint rule + CI                       |
| Formatting                                        | —                 | —                                            | `check-edited-file` (Prettier)                                            | `format:check` in CI                   |
| Tests pass before done                            | ✅                | —                                            | —                                                                         | `pnpm verify` (lefthook pre-push + CI) |

## Notable facts used

- Permission rules: `Bash(cmd *)` wildcard. Deny beats ask beats allow. `Read(./path)` and `Edit(/path)` use gitignore syntax, anchored at the project for `/path` in project settings. Rules can be bypassed by indirect commands, which is why hooks back them up.
- Hooks: `PreToolUse` can return `permissionDecision: "deny" | "ask" | "allow"` as JSON on stdout (exit 0). `PostToolUse` exit code 2 feeds stderr back to Claude. `SessionStart` stdout is added to context. `${CLAUDE_PROJECT_DIR}` is available.
- Hooks are Node scripts started through `.claude/hooks/run.sh`, which finds Node even when Claude Code is launched without nvm on PATH (desktop app). Guard hooks **fail closed** if Node is missing.
- `.claude/settings.local.json` and `CLAUDE.local.md` are personal and gitignored.
- Turborepo writes an agent-guidance block into `AGENTS.md`. Claude Code reads `CLAUDE.md` instead when both exist, so the useful part (read version-matched docs in `node_modules`) is repeated in CLAUDE.md.

## Sources

- https://code.claude.com/docs/en/memory
- https://code.claude.com/docs/en/settings, https://code.claude.com/docs/en/permissions
- https://code.claude.com/docs/en/hooks
- https://code.claude.com/docs/en/skills
- https://code.claude.com/docs/en/sub-agents
- https://supabase.com/docs/guides/getting-started/mcp
- https://developers.cloudflare.com/agents/model-context-protocol/mcp-servers-for-cloudflare/
- https://github.com/upstash/context7
