---
name: db-migration
description: Create a Supabase database migration safely (new tables, columns, policies, functions) with RLS and tests. Use for any change under supabase/.
argument-hint: "[migration-name] [what it changes]"
disable-model-invocation: true
---

# Database migration: $ARGUMENTS

Read `.claude/rules/database.md` first.

1. **Never edit an existing migration.** Create a new one with `pnpm exec supabase migration new <snake_case_name>`. The hooks block edits to existing files.
2. Write the SQL in that new file:
   - tables in the `public` schema only if the portal must reach them through the Data API; internal tables go in the `private` schema;
   - `alter table … enable row level security;` right after every `create table`;
   - policies for **each** operation (`select`/`insert`/`update`/`delete`) and **each** role: `anon`, `authenticated` owner, company staff, agency staff with `aal2`. Deny by default. No `using (true)` on tenant data;
   - `company_id` on every tenant row, with foreign key and index;
   - `security definer` functions always `set search_path = ''` and use fully qualified names;
   - localized text as `jsonb` `{en, ar}`, with a check constraint where required;
   - timestamps `created_at`/`updated_at` as `timestamptz` with defaults.
3. **Tests** in `supabase/tests/` (pgTAP). Cover:
   - owner A cannot read or write company B, for every operation;
   - anonymous users are denied;
   - staff without `aal2` are denied cross-company access;
   - functions reject invalid input.
4. Apply locally (`pnpm exec supabase db reset` on the **local** stack only) and run the database tests.
5. Regenerate types: `pnpm exec supabase gen types typescript --local > packages/data/src/database.types.ts` (by command only; the hooks block hand edits).
6. Run the `security-reviewer` agent on the migration and tests. Fix every finding.
7. Remote projects get the migration only through the `migrate` GitHub workflow, never from a laptop.
