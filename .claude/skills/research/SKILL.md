---
name: research
description: Research a library, API or technical question against current official sources and the installed version before writing code, and save a sourced note in docs/research. Use whenever correct usage of a dependency or platform (Puck, Next.js, Supabase, Cloudflare, Tailwind, Hono, next-intl, Zod, Playwright, pnpm, Turborepo) is not already verified in docs/research.
argument-hint: "[topic, optionally with prompt id]"
---

# Research: $ARGUMENTS

1. **Check existing notes first.** Search `docs/research/` for this topic. If a recent note (under 60 days old) answers the question for the installed version, use it and stop.
2. **Find the installed version**: `pnpm why <pkg>`, or read `node_modules/<pkg>/package.json` in the relevant workspace.
3. **Read version-matched sources first:**
   - bundled docs (`node_modules/next/dist/docs/`, `node_modules/turbo/docs/`);
   - the package README;
   - `*.d.ts` types.
4. **Then official docs and changelogs**, via the Context7 or Cloudflare-docs MCP servers or WebFetch on the official domain. Check release notes between the version you know and the installed one.
5. **Check health:**
   - `npm view <pkg> version time.modified license peerDependencies engines`;
   - open critical issues;
   - security advisories.
6. **Write the note** at `docs/research/YYYY-MM-DD-<topic-slug>.md`, following the `researcher` agent's template: summary, verified facts with sources, recommended approach, pitfalls, conflicts and unverified items, sources.
7. **Report back**: the summary bullets and the note's path. Clearly mark anything unverified.

For large or parallel topics, delegate each one to the `researcher` agent.
