# Studio filesystem access, safe copy, git status, diff (P1-07)

Date: 2026-10-06 · Installed versions: next@16.3.7 (apps/studio/node_modules/next/package.json), prettier@3.9.9 (engine dep), Node 24, git 2.50.1 (Apple). Supabase Auth research (first checklist item) is NOT covered here.

## Summary (what to do)

- Use **server actions** (`"use server"` files) for all mutations (use template, save as template, save settings). Return a typed result union (`{ ok: true, ... } | { ok: false, error }`), never throw for expected errors. Use route handlers only for things that are not form/mutation calls (e.g. a GET JSON preview or file download); not needed otherwise.
- Every action must itself check the `aal2` session and validate every input (docs: actions are public POST endpoints; render-time gating is not a boundary). Do not rely on the built-in Origin/Host CSRF check alone, and do not add `allowedOrigins` (same-origin on 127.0.0.1:3100 only).
- `import "server-only"` works without installing the package (Next 16 ships `next/dist/compiled/server-only`); installing is optional (only for lint rules on extraneous deps). Put it at the top of every fs/engine/git module.
- Filesystem layer: validate with engine `SLUG`, `path.resolve(root, name)` + `path.relative` check, `lstat`/`realpath` on the parent, refuse if target exists. Build the new folder under `<root>/.tmp-<random>/<slug>/` (NOT a differently named temp folder, because the engine validates `basename(dir) === slug`), then `renameSync` to `<root>/<slug>`; `rmSync(tmp, {recursive, force})` on failure.
- Engine has `loadTemplate`, `loadSite`, `writeSite`, `validateSite` but **no writeTemplate, no copy/transform helpers, no id regeneration**. P1-07 must add a `writeTemplate` (and write `catalog-seed.json`) either in the engine (preferred: next to writer.ts, exported via `./node`) or in a studio server module. Section ids: `crypto.randomUUID()` (already the repo convention, `packages/sections/src/core/fields.ts` `newItemId`).
- Git hints: `execFile("git", ["status","--porcelain=v1","-z","--","sites","templates"], {cwd: repoRoot})`, parse NUL records, map to first path segments; treat any failure as "unknown" (no hint), never crash the library.
- Diff preview: no dependency needed for a first version: line diff of `canonicalJson` output via a small LCS in a studio util; if a nicer diff is wanted, `diff@9.0.0` (BSD-3-Clause, 616 KB unpacked) is acceptable but must be pinned and justified per CLAUDE.md rule 10. Recommendation: own LCS (files are small, pretty-printed JSON).
- Heads-up: `templates/` currently contains only README.md (Base template comes in P1-15). Acceptance criterion 2 ("Use template with the Base template") cannot be run against a real template yet; tests need a fixture template. Raise with the user.

## Verified facts

- Fact: Server Functions are async, invoked via POST only; `"use server"` at top of a file marks all exports; Client Components can import but not define them; forms get `FormData`; "always verify authentication and authorization inside every Server Function". Source: `apps/studio/node_modules/next/dist/docs/01-app/01-getting-started/07-mutating-data.md`.
- Fact: Built-in protections: Origin compared to Host/X-Forwarded-Host (mismatch rejected); 1 MB body cap by default; encrypted action IDs, dead-code elimination of unused actions; closure variable encryption. Framework protections "are not a substitute" for per-action auth + input validation + constrained return values. Source: `.../02-guides/server-actions.md` (lines ~80-100).
- Fact: `serverActions.allowedOrigins` (extra hosts, matched on the `host` incl. port, `*`/`**` wildcards) and `bodySizeLimit` (bytes or `'2mb'`) are configured under **`experimental.serverActions`** in the docs. A request with no `Origin` header is allowed through with a warning. Check runs in dev and prod. Source: `.../03-api-reference/05-config/01-next-config-js/serverActions.md`. Type exists at `next/dist/server/config-shared.d.ts:928` (`serverActions?:` under experimental).
- Fact: `refresh()` (from `next/cache`) can only be called inside Server Actions; `revalidatePath` from `next/cache`; code after `redirect()` does not run (it throws), so revalidate before redirect. Sources: `.../04-functions/refresh.md`; `02-guides/server-actions.md`.
- Fact: Actions are executed one at a time by the client dispatcher ("an implementation detail and may change"). Source: 07-mutating-data.md.
- Fact: `cookies()` and `headers()` are async (`await cookies()`); `cookies().set/delete` only in Server Functions / Route Handlers. Source: `.../04-functions/cookies.md` (line 6, 67).
- Fact: `server-only` / `client-only` installation is optional; Next handles the import internally and the npm package contents are not used. `apps/studio/node_modules/next/dist/compiled/server-only/{index.js,empty.js}` exists. Source: `.../01-getting-started/05-server-and-client-components.md` lines 562-602. Not installed as a separate package in the repo (searched).
- Fact: `useActionState` forms: React API (not re-read in Next docs here); form `action` receives `(prevState, formData)` when wrapped. Source: react.dev (unverified in this session: not fetched). Verify the signature in `@types/react` of the installed React before use.
- Fact: Engine slug rule: `SLUG = ^[a-z0-9]+(?:-[a-z0-9]+)*$` (no dots, slashes, uppercase, so traversal strings cannot match; no length limit in the regex, add one, e.g. 63). Source: `packages/engine/src/text.ts`. The loader already checks page ids with `SLUG` before using them as paths (`loader.ts` readDesign).
- Fact: `validateDesign` requires `basename(dir)` to equal `slug` (sites) or `template` (templates). Source: `packages/engine/src/loader.ts` (~line 255). Consequence: a temp folder must keep the final leaf name.
- Fact: `writeSite(dir, {site, pages}, {sectionRegistry})` validates, formats via Prettier (`resolveConfig(path)`), writes `pages/*.json` then `site.json` last, per-file atomic (temp + rename in same folder), skips unchanged files, reports orphan pages; `mkdirSync(pages, {recursive})` creates the folder. Not atomic as a whole. Source: `packages/engine/src/writer.ts`. It accepts a `SiteFile` only (`siteFile` strict schema: slug, companyId, status, provenance{template, commit}, domains, ...).
- Fact: Loader API: `loadSite(dir, opts)`, `loadTemplate(dir, opts)` (returns `template`, `pages`, `catalogSeed|null`, `upgrades`), `validateSite`; `DesignError` has `problems[]`. Entry `@alahillah/engine/node` re-exports them plus `writeSite`. Source: `packages/engine/src/node.ts`, package.json `exports`.
- Fact: Template schema is `templateFile` (strict): schemaVersion, template, title, description, profile, theme, modules, locales, pages (no slug/companyId/domains/provenance/status). Catalog seed: `catalogSeed` (`catalogFormat: 1`, categories, services with ids that are slugs). Source: `packages/engine/src/schemas.ts` lines 132-163.
- Fact: Section instances are `{type, props:{id, _v, ...}}`; slots are props arrays of sections, names from `sectionRegistry.slots(type)` (`SectionRegistry.slots`). Source: `schemas.ts` 107-112; `packages/engine/src/upgrades.ts` 40-52; `packages/sections/src/registry.ts` exports `sectionRegistry`.
- Fact: Array-item ids also exist inside props (translations follow items by id, ADR-0010; see `apps/studio/lib/bilingual/index.ts` header and `newItemId()` using `crypto.randomUUID()`).
- Fact: Studio `package.json`: `dev` = `next dev --hostname 127.0.0.1 --port 3100`; depends on `@alahillah/engine`, `i18n`, `sections`, `ui`, `@puckeditor/core`, next-intl; no `server-only`, no supabase packages yet. Source: `apps/studio/package.json`.
- Fact: `next.config.ts` has `reactStrictMode`, `transpilePackages` for engine/i18n/modules/sections/ui, wrapped with `createNextIntlPlugin("./i18n/request.ts")`. Routes: `app/(studio)/{layout,page}.tsx`, `(studio)/{dev,gallery,spikes}`, plus `(gallery)/dev`, `(section-gallery)/gallery`, `section-placeholders/[name]`. Nothing in studio currently imports `@alahillah/engine/node` (grep found no hits). Source: files read.
- Fact: `designs:validate` script exists in root package.json (`node packages/engine/bin/validate-designs.ts`), used by `pnpm verify`. Source: /package.json.
- Fact: `diff` npm: 9.0.0, BSD-3-Clause, 615,597 B unpacked. `jsondiffpatch` 0.7.6 MIT (not needed). Source: `npm view` run 2026-10-06. Advisories not checked.
- Fact: `git --version` 2.50.1 present locally. `git status --porcelain=v1 -z` output: records `XY<space>path\0`; renames/copies add a second NUL-terminated path (original path follows). Source: git-status(1) docs (from knowledge; unverified in this session).

## Recommended approach

Server vs route handlers: actions for mutations (single round trip, returns UI refresh, CSRF/Origin check, encrypted IDs). Route handler only if you need GET or a non-React client. Reads for the library happen in Server Components directly (no action).

Action shape:

```ts
// app/(studio)/_actions/use-template.ts
"use server";
import "server-only";
export type Result<T> = { ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string,string> };
export async function useTemplateAction(_prev: Result<{slug:string}> | null, form: FormData): Promise<Result<{slug:string}>> {
  const session = await requireAal2();          // re-check inside the action
  const input = useTemplateSchema.safeParse(Object.fromEntries(form)); // zod
  if (!input.success) return { ok: false, error: "invalid", fieldErrors: ... };
  ...compensating steps...
  revalidatePath("/");  // then redirect(`/sites/${slug}`) after, redirect throws
}
```

Client: `const [state, action, pending] = useActionState(useTemplateAction, null)` (React 19 signature; confirm in installed types).

Path safety module (`apps/studio/lib/server/paths.ts`):

```ts
const REPO = resolve(process.cwd(), "../.."); // or find root by walking up to pnpm-workspace.yaml (prefer explicit)
export function resolveDesignDir(kind: "sites" | "templates", name: string): string {
  if (name.length > 63 || !SLUG.test(name)) throw new PathError("bad name");
  const root = join(REPO, kind);
  const dir = resolve(root, name);
  const rel = relative(root, dir);
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel) || rel.includes(sep))
    throw new PathError("escape");
  return dir;
}
```

SLUG already blocks `..`, `/`, `\`, NUL, case tricks; the relative check is defence in depth. Symlinks: `realpathSync(root)` must equal `root` (no symlinked `sites/`); for existing targets use `lstatSync` and refuse symlinks. Existence: `lstatSync` (catch ENOENT) and refuse if it exists, including on case-insensitive macOS (slug is lower-case so OK).

Atomic copy ("Use template"):

1. `tmpParent = mkdtempSync(join(sitesRoot, ".tmp-"))`; `dir = join(tmpParent, slug)`.
2. `loadTemplate(templateDir)`; build `SiteFile` (slug, companyId, status draft, provenance {template, commit: git rev-parse --short HEAD or null}, empty domains, profile from form, copy theme/modules/locales); pages with fresh section ids (recursive walk using `sectionRegistry.slots(type)`; replace `props.id` with `crypto.randomUUID()`; also consider array item ids: unverified whether to keep, keeping is harmless because ids are scoped per document).
3. `await writeSite(dir, ...)` (validates), write `catalog-seed.json` with the same formatter.
4. `renameSync(dir, finalDir)` (re-check `finalDir` does not exist right before; on macOS/Linux rename of a directory onto an existing empty directory succeeds, onto a non-empty one fails ENOTEMPTY, so the lstat check matters), `rmSync(tmpParent, {recursive:true, force:true})` in `finally`.
5. Order the compensation stack: Supabase company/site rows and catalog rows, then folder rename last or first? Suggest: validate -> build temp folder -> insert DB rows -> rename folder; on a DB failure delete rows created and remove temp; on rename failure delete rows. Record each created id for rollback; unit-test with injected failing steps.

Save as template: add a pure `siteToTemplate(site, pages, {name, title, ...})` in the engine (drops slug/companyId/status/provenance/domains/notification emails; placeholders for profile; new section ids), a `writeTemplate(dir, doc, options)` mirroring `writeSite` (needs a `validateTemplate` exported from loader.ts, since `validateDesign("template", ...)` is private). Reuse the same temp-parent + rename pattern under `templates/`.

Git status:

```ts
const { stdout } = await promisify(execFile)(
  "git",
  ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--", "sites", "templates"],
  { cwd: REPO, maxBuffer: 4 * 1024 * 1024, timeout: 5000 },
);
// split("\0"); for each record: status = r.slice(0,2); path = r.slice(3); if status[0] is R or C, skip the next record (original path)
// key = path.split("/")[0..1] -> "sites/<slug>" or "templates/<name>"; changed if any record
```

`execFile` does not use a shell; args are constants (no user input). A scoped pathspec is fast (ms to tens of ms on a small repo). Catch `ENOENT` (git missing) / non-zero exit (not a repo) and return `null` meaning "unknown"; the UI shows no badge. Do it once per library render, not per folder.

Next config: add `serverExternalPackages` only if bundling `prettier` (used by the writer) breaks; unverified, test it. Docs: `.../05-config/01-next-config-js/serverExternalPackages.md`. Keep engine in `transpilePackages` (already). Import `@alahillah/engine/node` only from `server-only` modules so `node:fs` never reaches client bundles.

Diff: canonical JSON text (`canonicalJson` from the engine, same bytes the writer would produce) of the would-be template vs. nothing (new folder) is a pure addition; the useful before/after is "source site" vs "template" per file. Implement a ~40-line LCS line diff over `split("\n")`, render `+`/`-` lines with `dir="ltr"` (JSON is LTR even on Arabic pages). Files are small, so O(n·m) is fine; cap at e.g. 5,000 lines then fall back to "N lines changed".

## Pitfalls / gotchas

- Docs show `serverActions` under `experimental`; the installed type confirms it. Do not set `allowedOrigins` loosely. The Origin check passes when `Origin` is absent (only a warning), so it is not an auth substitute: with a localhost tool any local process can POST. The aal2 check per action is the real control.
- `127.0.0.1:3100` vs `localhost:3100` are different origins/hosts; open the studio on the bound host, or Origin/Host mismatch can arise through proxies only (same host in both headers when browsed directly). Next also has `allowedDevOrigins` for dev assets (not researched).
- Action return values and thrown errors are serialized/sanitized; return plain messages, never raw `DesignError` or absolute paths.
- Actions are dispatched one at a time by the client; do not assume parallelism, and guard double-submit (`pending`).
- `redirect()` throws; keep it outside try/catch (or rethrow with `unstable_rethrow`; see `.../04-functions/unstable_rethrow.md`).
- `writeSite` creates `pages/` itself but not the site folder parent logic for rename; its Prettier config lookup uses the path, so a temp folder under the repo still gets the repo's `.prettierrc` (inside `.tmp-*` under `sites/`). Check `.prettierignore`/`.gitignore` so leftover `.tmp-*` folders are ignored and cleaned (add startup sweep of stale `.tmp-*`).
- `loadSite` of a folder name starting with `.` must be skipped by the library listing; only list dirs matching `SLUG`.
- Templates folder is empty right now (see summary).
- Orphan pages: `writeSite` never deletes page files removed from `site.json`; settings editing should not remove pages anyway.

## Conflicts and unverified items

- No conflict among sources; but `allowedOrigins`/`bodySizeLimit` live under `experimental` in 16.3 docs while the feature is described as stable elsewhere: follow the installed types.
- Unverified: `useActionState` exact types in installed React; git porcelain rename record layout; whether Turbopack bundles `prettier` in a server action without `serverExternalPackages`; `diff@9` advisories; whether array-item ids should be regenerated on copy.
- Not researched: Supabase Auth/MFA/`@supabase/ssr` (separate checklist item), `proxy.md` (Next 16 replacement for middleware, could do the aal2 redirect; `.../03-file-conventions/proxy.md` exists, read it before choosing between proxy and per-layout checks. Per docs, still check auth in each action).

## Sources

- apps/studio/node_modules/next/dist/docs/01-app/01-getting-started/07-mutating-data.md
- apps/studio/node_modules/next/dist/docs/01-app/02-guides/server-actions.md
- apps/studio/node_modules/next/dist/docs/01-app/02-guides/data-security.md
- apps/studio/node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/serverActions.md
- apps/studio/node_modules/next/dist/docs/01-app/03-api-reference/04-functions/{refresh,cookies}.md
- apps/studio/node_modules/next/dist/docs/01-app/01-getting-started/05-server-and-client-components.md
- packages/engine/src/{text,loader,writer,schemas,node,upgrades,canonical-json}.ts, packages/engine/package.json
- packages/sections/src/{registry.ts,core/fields.ts}; apps/studio/{package.json,next.config.ts,lib/bilingual/index.ts}
- templates/README.md; docs/prompts/phase-1/P1-07-studio-shell.md
- `npm view diff`, `npm view jsondiffpatch` (2026-10-06)
