# Supabase

- `migrations/`: SQL migrations, **append-only**. Create with `pnpm exec supabase migration new <name>`; never edit an existing file.
- `tests/`: pgTAP tests. Every table and policy is tested for cross-company isolation.
- `config.toml` is created by `supabase init` in prompt `P0-02`.

Remote projects receive migrations only through the `migrate` GitHub workflow. See `.claude/rules/database.md`.
