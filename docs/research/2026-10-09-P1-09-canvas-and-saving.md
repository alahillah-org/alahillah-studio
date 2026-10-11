# Canvas theme/fonts, unsaved-changes guard, atomic saving, drafts (P1-09)

Date: 2026-10-09 · Installed versions: next@16.3.7, @puckeditor/core@0.23.0, react@19, prettier (via engine)

## Summary (what to do)

- **Fonts:** statically import all 4 pair CSS files in the editor route's layout (about 13 KB of CSS in total, 4 Fontsource files). Do NOT try `?url`. Scope the pair per site by setting `themeToCssVariables(theme)` as inline style on a wrapper `<div>` inside the canvas (and on the preview root). Wrapper variables beat the `:root` values the pair files set, so whichever file is last imported cannot leak. Font binaries are only fetched when a face is used (unicode-range + family actually referenced), so unused pairs cost no font downloads.
- Puck's `CopyHostStyles` mirrors host `<style>`/`<link>` into the iframe and keeps a MutationObserver on the host head, so host CSS (including @font-face) reaches the canvas with no extra code. Keep the existing `lang`/`dir` iframe override from the P0-01 spike.
- **Unsaved guard:** `beforeunload` (reload/close/external) + `Link onNavigate` with `e.preventDefault()` + `confirm` for in-app links. Next 16 has NO router events and `onNavigate` does not fire for `router.push` or back/forward. For back/forward use a `history.pushState` sentinel + `popstate` handler (small hand-rolled hook, no new dependency). Route every in-editor exit link through one `GuardedLink` component.
- **Saving:** reuse `writeSite(dir, doc, {sectionRegistry})` from `@alahillah/engine/node`. It already validates, canonicalises, Prettier-formats and writes each file atomically (temp + rename). A page-only save = load site, replace one page in the list, call `writeSite`. Never pass the whole upgraded pages list for unrelated pages without `siteJsonOnly` considerations (see pitfalls).
- **Pages panel must respect:** unique page ids (slug regex), unique per-locale page slug, exactly one home (`""` slug) per published locale, every id in `site.json.pages` has a page file and vice versa, at least 1 page.
- **Drafts:** localStorage, key `studio:draft:v1:<siteSlug>:<pageId>`, value `{savedAt, baseHash, data}`; debounce 1 s writes; clear on successful save and on explicit discard; on load, offer Restore/Discard only if the draft differs from disk and `baseHash` is checked. Catch `QuotaExceededError`, never swallow silently (show a toast "draft not stored").

## Verified facts

### 1. Fonts / theme in the iframe

- Each pair file = Fontsource `@import`s + `:root` variables: `packages/ui/fonts/cairo.css:1-14`; ibm-plex imports 4 static weights `packages/ui/fonts/ibm-plex.css:7-10`. Files: alexandria-noto-kufi, cairo, ibm-plex, readex-pro (+ typography.css). Export map `"./fonts/*.css"`: `packages/ui/package.json:12`.
- Sizes of the `wght.css` Fontsource files: 1.6-4.5 KB each (~15 KB all, `wc -c` on `packages/ui/node_modules/@fontsource*`); the pair files only add `@import`s. The comment at `cairo.css:2-3` states the browser downloads only the faces a page uses (unicode-range).
- `typography.css` builds stacks from `--font-latin-*`/`--font-arabic-*` (`packages/ui/fonts/typography.css:3-4, 14-25`), with `:root:lang(ar)` overrides at line ~22. NOTE: those rules are on `:root`, and `var()` resolves at the element where it is computed, so a wrapper that sets `--font-latin-body` etc. changes `--ah-font-body` only for elements that re-declare it. `--ah-font-body` is declared on `:root` and resolves there, so **a wrapper's `--font-*` do not affect `--ah-font-body`**. Mitigation: also set `--ah-font-body`/`--ah-font-heading` is not part of `themeToCssVariables`. Cheapest fix: apply the variables to the iframe `<html>` (the same element that gets `lang`/`dir` in the spike's `locale-context.tsx` MutationObserver), not a child wrapper. This is an inference from CSS rules; verify in the spike (open question 1).
- `themeToCssVariables` returns colours, radius, `--font-pair` and `...fontPairCssVariables(pair)`: `packages/engine/src/theme.ts:177-188`; `fontPairCssVariables` at `theme.ts:93-102`.
- Current usage: studio `(studio)/layout.tsx:3`, gallery layouts and portal import `alexandria-noto-kufi.css` statically; `apps/studio/app/globals.css:4` imports `typography.css`. Site renderer also hardcodes the default pair, with a comment that P1-10 will use the snapshot theme's pair (`apps/site-renderer/app/[locale]/layout.tsx:5-8`). So nothing loads other pairs yet.
- Puck `CopyHostStyles` (`@puckeditor/core@0.23.0/dist/chunk-55V3NZVF.mjs` ~11455-11600): clones host `<style>`/`<link>` nodes into iframe head (`cloneNode`, line ~11512), dedupes by hash, and uses a `MutationObserver` on the host for add/remove; `syncHostStyles` defaults to true. Prior spike finding on `<html>` attributes copied once at mount: `docs/research/2026-09-30-P0-01-puck-arabic-editing.md:47, 131`.
- Next docs bundled contain no `?url` CSS import for Turbopack (grep of `docs/01-app/03-api-reference/05-config` found nothing). Treat `?url` as unverified/unsupported.

Evidence for the recommendation: static import costs ~15 KB CSS parsed once in the studio (local tool, no network cost); runtime injection needs a CSS URL that Next/Turbopack does not give us, or a server action reading the CSS and inlining it (relative `url()` to fonts would break). Dynamic `import("...css")` in a client component is unverified for Next 16 and would add async flash of fallback fonts.

### 2. Unsaved-changes guard

- `Link` `onNavigate(e)`: called during client-side navigation, `e.preventDefault()` cancels it. Not fired for modifier-clicks, external URLs, `download` links. Source: `apps/studio/node_modules/next/dist/docs/01-app/03-api-reference/02-components/link.md:453-497, 498-504`.
- No router events API in the app router docs; `useRouter` docs (`use-router.md`) list push/replace/back/forward/refresh/prefetch only. `router.push/back` have no cancel hook. (`useLinkStatus` only reports pending state; it cannot cancel. Not found as a guard in docs.) The docs mention only that users can leave "via next/link elements out of your control, or via browser controls" (`preserving-ui-state.md:186`).
- Standard web APIs: `beforeunload` (set `e.preventDefault()`; browsers show a generic message), `popstate` for back/forward.

### 3. Writing and loading

- `writeSite(dir, {site, pages}, {sectionRegistry, siteJsonOnly?})`: `packages/engine/src/writer.ts:96-115`. Steps: `validateSite` (same checks as loader) -> `canonicalJson` + Prettier with repo config (`writer.ts:55-58`) -> per file `writeAtomic` = `wx` temp file `.<name>.<rand>.tmp` in same folder then `renameSync` (`writer.ts:60-69`) -> unchanged files skipped by byte compare (`writer.ts:79-82`) -> `site.json` last. Pages first then site.json so site.json never lists a missing page. A whole save is not atomic across files (doc comment `writer.ts:88-93`). Orphan page files are reported, never deleted (`writer.ts:84-87`).
- `siteJsonOnly` exists because loader-upgraded pages in memory must not be written back to delivered sites (rule 2) (`writer.ts:38-43`). **For P1-09 page saves, the page set is the user's edits of one page, but the OTHER pages in the `pages` array come from the loader (upgraded in memory) and writeSite would write them if their bytes differ.** Mitigation: either call writeSite with only changed pages... not possible (validateSite requires the full list, `loader.ts:316-327`), so either (a) accept that unchanged-but-upgraded pages get rewritten only when the user opened the site in the editor (decide with the user; this touches rule 2), or (b) add an engine option such as `onlyPages: string[]`. Needs a decision (open question 2).
- Studio server helpers: `apps/studio/lib/server/stores.ts:84-94` `siteFolders.createSite` uses `createDesignFolder` (`paths.ts:73-95`: mkdtemp `.tmp-*` under the kind folder, `fill`, then `renameSync` to target) for whole-folder creation; `designDir`/`isDesignName`/`assertNoSymlinks` (`paths.ts:38-110`) guard paths; `repoRoot()` honours `STUDIO_REPO_ROOT` (`paths.ts:25`); `steps.ts` `runSteps` gives compensating undo (`steps.ts:30-58`); `commit.ts` only returns `git rev-parse` HEAD. There is no existing "save page"/"load site for edit" server function; `use-template.ts`/`save-template.ts` are the patterns (not read in detail).
- site.json page list: `siteFile.pages: z.array(slug).min(1)`, "page ids in navigation order" (`packages/engine/src/schemas.ts:80-81`), uniqueness refine (`schemas.ts:101-103`). Page file: `{id: slug, slug:{en?,ar?} (pageSlug), nav: localizedText, seo:{en?,ar?: {title 1-200, description <=400}}, puck:{root, content: SectionInstance[], zones?}}` (`schemas.ts:114-128`); strict objects (no extra keys). Section instance `{type: PascalCase, props:{id, _v>=1,...}}` (`schemas.ts:108-111`).
- Slug rules: page id regex `^[a-z0-9]+(-[a-z0-9]+)*$` (`text.ts:15-19`); page slug: `""` = home, else `/`-joined segments of letters (any script) / 0-9 with single hyphens, NFC, no Arabic-Indic digits or tashkeel (`text.ts:21-35`).
- Loader/validator invariants (`loader.ts:270-342`, validateDesign): duplicate page ids; every listed id has a page file and every page file is listed; folder name equals `site.slug`; modules valid; legacy `puck.zones` must be empty; localized text checks (`checkLocalizedText`); sections must exist in registry with valid `_v` (`validateSections`); slugs unique per locale (`checkSlugs`, `loader.ts:329-342`, only among pages that define that locale's slug).
- Publish-time rules in snapshot (not at write time): a page without slug or seo title for a locale is dropped for that locale (`snapshot.ts:317-321`); duplicate resolved slug is an error and a published locale must have a home page (slug `""`) (`snapshot.ts:389-400`). The pages panel should warn on these even though `writeSite` doesn't enforce them.
- Pages panel operations map to: add (new page file + id appended to site.json.pages), delete (remove id from `pages`; file becomes an orphan, never deleted by writer: either delete explicitly in the server action or leave and report), reorder (only site.json), rename id (changes filename -> treat as add+remove), edit slug/nav/seo (page file).

### 4. localStorage drafts (general web practice, no repo source)

- localStorage is synchronous, ~5 MB per origin (about 5 M UTF-16 chars in Chromium/Safari; Firefox 5 MB), throws `QuotaExceededError` on overflow. MDN Storage quotas: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria (not fetched in this pass; general knowledge, mark as unverified detail).
- A Puck page JSON is typically tens of KB, so one draft per page key is fine; keep only the latest draft per site/page (overwrite same key).

## Recommended approach

Fonts:

```tsx
// app/(studio)/.../editor/layout.tsx (or the editor route's layout)
import "@alahillah/ui/fonts/alexandria-noto-kufi.css";
import "@alahillah/ui/fonts/cairo.css";
import "@alahillah/ui/fonts/ibm-plex.css";
import "@alahillah/ui/fonts/readex-pro.css";
// overrides.iframe: set style vars on the iframe document element, plus lang/dir
useEffect(() => {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(themeToCssVariables(theme))) root.style.setProperty(k, v);
}, [theme]);
```

Because the pair CSS files declare `:root{--font-*}` and the last import wins, inline style on `<html>` (higher precedence than stylesheet rules) is what selects the pair. Check that the studio's own `alexandria-noto-kufi.css` import in `(studio)/layout.tsx:3` is not overriding for the app chrome unintentionally (the chrome would then also be affected by `:root` order: the chrome's font would become whichever pair imported last; fix by scoping chrome fonts via explicit variables on the studio `<body>`, or by importing the editor pair files only in the editor route layout, which Next still bundles into that route's CSS chunk; CSS from client-nav-visited routes can persist in `<head>`, so don't rely on removal).

Unsaved guard (one hook, `useUnsavedGuard(dirty)`):

```tsx
useEffect(() => {
  if (!dirty) return;
  const onBeforeUnload = (e: BeforeUnloadEvent) => {
    e.preventDefault();
  };
  window.addEventListener("beforeunload", onBeforeUnload);
  // back/forward: add a sentinel entry and re-push if the user cancels
  history.pushState({ guard: true }, "");
  const onPop = () => {
    if (!confirm(t("leave"))) history.pushState({ guard: true }, "");
    else history.back();
  };
  window.addEventListener("popstate", onPop);
  return () => {
    window.removeEventListener("beforeunload", onBeforeUnload);
    window.removeEventListener("popstate", onPop);
  };
}, [dirty]);
// GuardedLink: <Link onNavigate={(e) => { if (dirty && !confirm(t("leave"))) e.preventDefault(); }} />
```

The popstate sketch needs spike verification (Next's own history handling; sentinel entry on cleanup leaves one extra history entry, handle by `history.back()` on cleanup only if sentinel is current). Programmatic `router.push` from the editor (e.g. after save) must happen after `dirty=false`.

Saving: server action `savePage(siteSlug, pageId, pageJson)` and `savePagesList(siteSlug, siteJsonPages, pagesMeta)`: `designDir(root,"sites",slug)` -> `loadSite` -> build new `SiteDocument` -> `writeSite`. Return `{written, orphans}` and the engine's `DesignError` problems verbatim for the UI. Re-validate on the server; never trust the client JSON. Add a base-hash/mtime check (optimistic concurrency) so two tabs or a `git pull` don't clobber each other.

Drafts: key `studio:draft:v1:<siteSlug>:<pageId>`; value `{v:1, savedAt, baseHash, data}` where `baseHash` = hash of the canonical JSON loaded from disk. On mount: if a draft exists and its `baseHash` equals current disk hash and data differs -> banner "Restore unsaved changes from <time>?" (Restore/Discard). If baseHash differs (file changed on disk) -> warn that it is stale, default to Discard but allow Restore. Clear on successful save, on Discard, and when the editor state returns equal to disk. Write debounced from Puck `onChange`; skip when not dirty.

## Pitfalls / gotchas

- `writeSite` rewrites every page whose canonical bytes differ, including pages the loader upgraded in memory (rule 2 risk). Decide approach before coding (open question 2).
- Deleting a page does not delete its file (writer only reports orphans).
- `confirm()` inside the iframe vs parent: attach guards on the parent window, not the Puck iframe.
- `onNavigate` not called for `router.push`, back/forward, modifier/new-tab clicks (those leave the page and rely on `beforeunload` only for same-tab hard loads).
- Fonts: pair CSS `:root` variables collide; `--ah-font-*` are computed on `:root`, so set vars on `<html>` of the iframe, not on a child.
- `ibm-plex` is static weights 400-700, others variable (`fonts/ibm-plex.css:7-10`): its CSS is larger.
- Puck copies `<html>` attributes once at mount (P0-01 finding): style vars set on `<html>` can be overwritten by that copy; set them in the same effect/observer that re-applies `lang`/`dir`.
- Prettier formatting runs on the server only (Node); do not import `@alahillah/engine/node` in client code.

## Conflicts and unverified items

1. Whether the iframe `<html>` inline style survives Puck's attribute sync, and whether `--ah-font-body` resolves per the analysis above: verify in the spike (`apps/studio/app/(studio)/spikes/puck-rtl`).
2. Page-save policy vs rule 2 (upgraded-in-memory pages): ask the user or add an engine option; engine change is out of research scope.
3. `?url` CSS imports and dynamic CSS `import()` under Turbopack: no support found in bundled docs, unverified.
4. localStorage quota figures are from general knowledge, not fetched.
5. Popstate sentinel approach is a pattern, not documented by Next; needs a test (Playwright) for back/forward.
6. `save-template.ts` / `use-template.ts` not read in detail; the implementer should mirror their error handling (`StepError`).

## Sources

- `apps/studio/node_modules/next/dist/docs/01-app/03-api-reference/02-components/link.md` (lines 453-504)
- `apps/studio/node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md` (line 186)
- `packages/engine/src/writer.ts`, `loader.ts` (270-342), `schemas.ts` (60-129), `text.ts` (15-35), `snapshot.ts` (317-400), `theme.ts` (93-188)
- `apps/studio/lib/server/{stores,steps,commit,paths}.ts`
- `packages/ui/fonts/*.css`, `packages/ui/package.json`, `packages/ui/README.md` ("Font pairs")
- `apps/studio/app/(studio)/layout.tsx`, `apps/studio/app/globals.css`, `apps/site-renderer/app/[locale]/layout.tsx`
- `@puckeditor/core@0.23.0/dist/chunk-55V3NZVF.mjs` (CopyHostStyles); `docs/research/2026-09-30-P0-01-puck-arabic-editing.md`
