# MCP servers (documentation and data access for Claude)

MCP servers give Claude live, version-accurate documentation, so it doesn't rely on memory. The project's `.mcp.json` enables two documentation servers for everyone:

| Server            | URL                                   | Use                                                                                                                                             |
| ----------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `context7`        | `https://mcp.context7.com/mcp`        | Current docs for libraries (Next.js, Puck, Supabase JS, Tailwind, Hono, next-intl, Zod…). An API key is optional (free, for higher rate limits) |
| `cloudflare-docs` | `https://docs.mcp.cloudflare.com/mcp` | Cloudflare Workers, KV, R2, Cloudflare for SaaS, Turnstile documentation                                                                        |

The first time you start Claude Code in this repo, approve these servers when asked. Run `/mcp` to check their status.

## Supabase MCP (add per developer, after P0-00)

Supabase provides an official hosted MCP server. It is powerful, so it's **not** committed to the repo. Each developer adds it locally, scoped to the **dev** project and **read-only**:

```bash
claude mcp add --transport http supabase "https://mcp.supabase.com/mcp?project_ref=<DEV_PROJECT_REF>&read_only=true&features=database,docs"
```

Then run `/mcp` inside Claude Code to sign in.

Rules (from Supabase's security guidance):

- **Never connect it to the production project.** Use the dev project only.
- Keep `read_only=true`. Schema changes happen only through migrations in git (`/db-migration`).
- Keep the `features` list minimal.
- Keep manual approval on for tool calls.

## Optional: Cloudflare bindings and observability

For debugging Workers, each developer can add `https://bindings.mcp.cloudflare.com/mcp` and `https://observability.mcp.cloudflare.com/mcp` locally (OAuth). Don't use them to change production resources; deploys go through CI.
