# P0-01 research: Puck 0.23 and Arabic (RTL) editing

Date: 2026-09-30 · Prompt: [P0-01](../prompts/phase-0/P0-01-spike-puck-arabic-editing.md) · Status: **spike run on 2026-09-30** (findings in section 9; items marked "manual" were confirmed by hand by May Phoo Wai on 2026-10-01; ADR-0010 accepted)

Method: the published package was downloaded with `npm pack @puckeditor/core@0.23.0` and its `package.json`, `.d.ts` files and `dist` code read directly. Also used: puckeditor.com docs, the `puckeditor/puck` repository (issues, PRs, CHANGELOG, `recipes/next`, via `gh`), the npm registry, and the Next.js 16.3.7 docs bundled in `apps/studio/node_modules/next/dist/docs/`. "Verified" means read in a primary source. "Inferred" and "unverified" are marked.

## Summary

- **Adopt `@puckeditor/core` 0.23.0** (latest, MIT, published 2026-08-07, peer `react ^18 || ^19`). Pin it exactly in the catalog. The 0.24 canary is active, but its release notes don't exist yet.
- **RTL is partly supported, undocumented and untested upstream.** PR #861 (0.18.2) moved editor CSS to logical properties and added RTL-aware drag-and-drop. That logic survived the 2026 drag-and-drop rework and has unit tests. It reads only the `dir` **attribute** on an ancestor, so we must set `dir` on the canvas iframe's `<html>`.
- **Content localization isn't supported.** The only maintainer guidance is to use a custom `{en, de}` field (Discussion #190, 2023). That is our approach A. Approach B (projection) has no precedent, and Puck's maintainers warn against driving the editor from changing data (#1800).
- **Rich text has no direction support.** Its alignment is physical (`left`/`right`), and turning alignment off is currently broken (#1848, open). Direction must come from the surrounding `dir` and CSS, or from a custom Tiptap extension.
- **No blockers found in research.** The spike must still prove Arabic typing, inline editing, reorder and undo in practice.

## 1. Package

| Fact           | Value                                                                                                                    | Source                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| Version        | 0.23.0 = `latest`, published 2026-08-07; canary `0.24.0-canary.6f40e09b` (2026-09-30)                                    | `npm view @puckeditor/core time`                                            |
| License        | MIT                                                                                                                      | `package.json`                                                              |
| Peers          | `react ^18 \|\| ^19` (we use 19.3.0)                                                                                     | `package.json`                                                              |
| Main deps      | `@dnd-kit/* 0.4.0` (exact), `@tiptap/* ^3.11.1`, `zustand ^5.0.3`                                                        | `package.json` (0.23.0 tarball). `main` has since moved Tiptap to `^3.30.4` |
| Entry points   | `.` (with a `react-server` condition → `dist/rsc.mjs`), `./rsc`, `./puck.css`, `./no-external.css`                       | `package.json` `exports`                                                    |
| `"use client"` | **Absent** from every dist file, so `<Puck>` must be wrapped in our own `"use client"` component                         | grep of `dist/*.mjs`                                                        |
| Releases       | 0.21.2 (04-01), 0.21.3 (06-08), 0.22.0 (06-25), 0.22.1–0.22.4 (07-13 to 07-29), 0.23.0 (08-07)                           | `gh release list`                                                           |
| Activity       | about 77 commits since 2026-07-02 (FedericoBonel 43, chrisvxd 14, xaviemirmon 11); 178 open issues; last push 2026-09-30 | GitHub API                                                                  |

**Maintenance risk:** pre-1.0, bus factor of 2–3 people, and every minor release since 0.19 changed behavior. Keep all Puck code in `apps/studio` (ADR-0004), so sections and the renderer never depend on it.

## 2. API we need (verified in `.d.ts`)

- **Component config:** `render`, `label`, `defaultProps`, `fields`, `permissions`, `inline`, `resolveFields`, `resolveData`, `resolvePermissions`, `metadata`. `render` receives props plus `id` and `puck: { renderDropZone, metadata, isEditing, dragRef }`.
- **Fields:** `text`, `number`, `textarea`, `select`, `radio`, `richtext`, `array` (`arrayFields`, `defaultItemProps`, `getItemSummary`, `min`, `max`), `object` (`objectFields`), `external`, `custom`, `slot`.
- **Custom field:** `{ type: "custom", render({ field, name, id, value, onChange, readOnly }), contentEditable? }`. The caret jump in controlled custom fields (#1642) was fixed in 0.23.0 (PR #1777).
- **Slot:** `{ type: "slot", allow?, disallow? }`. It is stored as an array of `{ type, props: { id, … } }` inside props. In `render`, it is a component you call as `<Slot />`.
- **Inline editing:** `contentEditable: true` on `text`, `textarea`, `richtext` and `custom` fields. Inside the editor, a string prop arrives as a React node, so sections must type such props `string | ReactNode` and render them as-is. Inline editing doesn't work on `root` (#1794, open).
- **Viewports:** `<Puck viewports={[{ width: 360, icon: "Smartphone" }, { width: 768, icon: "Tablet" }, { width: 1280, icon: "Monitor" }]}>`.
- **Header:** `overrides.headerActions` (or `renderHeaderActions`) is where the EN/AR switch goes.
- **Editor UI language:** `<Puck dictionary>` (new in 0.23, PR #1718). It takes about 80 keys and can change after mount. No Arabic dictionary is bundled. The docs say nothing about mirroring the editor chrome for RTL (unverified).
- **Utilities:** `migrate()`, `transformProps(data, { Component: (props) => props })` (pure, recurses into slots), `walkTree`, `resolveAllData`.
- **`<Render>`:** under the `react-server` condition, `import { Render } from "@puckeditor/core"` resolves to the RSC build. Not built or tested yet (P1-10 concern, not this spike).

Sources: https://puckeditor.com/docs/api-reference/components/puck, …/fields/text, …/fields/richtext, …/overrides/iframe, …/dictionary, …/puck-api, …/components/render, https://puckeditor.com/docs/integrating-puck/server-components.

## 3. RTL in the canvas

- The canvas iframe is created from `srcDoc` with a bare `<html>`, so there is **no `lang` or `dir` by default**. `CopyHostStyles` mirrors the host page's `<style>` and `<link>` into the iframe **and copies the host `<html>` and `<body>` attributes once at mount** (`syncAttributes(parentHtml, doc.documentElement)`, `dist/chunk-55V3NZVF.mjs` around line 11593). The research pass missed this; the spike found it (section 9). The studio's `<html lang="en" dir="ltr">` therefore overwrites whatever an `overrides.iframe` effect set before it, because child effects run before the parent's.
- `overrides.iframe({ children, document })` gives us the iframe `Document`. The official example sets attributes in `useEffect`. We will set `document.documentElement.lang` and `.dir` from the active locale.
- Drag-and-drop direction: `getDeepDir(el)` walks up ancestors reading `getAttribute("dir")`, and defaults to `ltr`. It ignores CSS `direction` and `lang`. `resolve-flow.ts` uses it to flip row order, and has RTL unit tests upstream.
  - The 0.23.0 dist passes `dir` at only one of three `getCollisionPosition` call sites (canvas drop). The sortable reorder and the outline use the default `ltr`.
  - Inferred: this matters only for horizontal flows. Our sections stack vertically.
  - **Test in the spike:** reorder in the canvas, in the outline, and inside horizontal array/slot content in AR.
- Issues: #595, #844, #529 are all closed by PR #861 (0.18.2). No open RTL, Arabic or bidi issue exists, and none has been filed since 2026-07-01.

## 4. Rich text

- The editor is Tiptap 3. It stores an **HTML string** (`editor.getHTML()`) and renders into `<div class="rich-text">`.
- Options: turn built-in extensions on or off with `options`, add Tiptap extensions with `tiptap.extensions`, and customise menus with `renderMenu` and `renderInlineMenu`.
- **No `dir` or bidi support.**
  - The align control offers `left`, `center`, `right` and `justify`, stored as inline `text-align`.
  - `textAlign: false` is ignored in 0.23.0, and pasted `text-align` survives (#1848, open, 2026-09-29).
  - Richtext inside an array field loses a typed `+` (#1849, open), which affects the FAQ if answers live in an array.
- **Spike plan:** first rely on `dir` on the iframe `<html>` plus `unicode-bidi: plaintext` on paragraphs (CSS only, no new dependency). Only if that fails, try a Tiptap global-attribute extension for `dir`. That needs `@tiptap/core` as a direct dependency, pinned to the version Puck resolves, and a separate approval.

## 5. Inline editing and keyboard

- Fixed:
  - #1745: caret lost after one character, 2026-08.
  - #1529: Backspace deleting a richtext component.
  - #1277: an AltGr letter triggered undo; fixed in 0.21.2, and the same class of bug could hit Arabic keyboard layouts.
- Open:
  - #1846: Backspace/Delete in inputs, interactive mode.
  - #1797: inline richtext stuck loading when `resolveData` is slow.
  - #1617: drag adds a spurious history entry.
- No upstream issue mentions Arabic, IME or composition input. That is **untested, not proven safe.**

## 6. Data, history and why approach B is risky

- The `data` prop is **initial only**. The docs say it "cannot be changed once `<Puck>` has been mounted", and the source confirms the state is built once.
- `onChange(data)` fires on every data change, including changes we dispatch ourselves.
- To replace the data after a locale switch there are three options:
  1. **`dispatch({ type: "setData", data })`.** It is shallow-merged and re-indexed, and logs an "expensive" warning. It is **not recorded in history** unless we pass `recordHistory: true`, so undo after a switch would restore the other locale's text.
  2. **Remount with `key={locale}`** and optionally `initialHistory`. This is clean, but the undo stack resets on every switch.
  3. **Take over history directly** via `usePuck().history` (`setHistories`, `setHistoryIndex`).
- Known fragility: #1736 (custom `onChange` mutating history), #1785 (undo shadowing the canvas), #1800 (changing data breaks focus), #1773 (slot remounting).
- **Spike plan for B:** remount on switch (option 2) as the baseline, and record the undo reset as a finding. `project()` and `merge()` stay pure and fully unit-tested. **As built, no "user edit only" guard is needed:** `merge(doc, project(doc, locale))` returns `doc` unchanged (tested, including items without ids, repeated ids and legacy non-`{en, ar}` values), so Puck's programmatic `onChange` calls are harmless.

## 7. Next.js 16.3.7 integration

- Pages and layouts are Server Components. A Puck `Config` holds functions, so it can't be passed from a server page. Import it inside the `"use client"` file, as the official `recipes/next` does. Sources: `next/dist/docs/01-app/01-getting-started/05-server-and-client-components.md`, https://github.com/puckeditor/puck/tree/main/recipes/next.
- `next/dynamic` with `ssr: false` is **not allowed** in Server Components; it must live in a client file (`02-guides/lazy-loading.md`).
- Global CSS from a package can be imported in an `app/` page or layout. The recipe imports `@puckeditor/core/puck.css` in the server `page.tsx` (`01-getting-started/11-css.md`).
- The studio's root layout hard-codes `<html lang="en" dir="ltr">`. That is fine, because the canvas iframe is its own document.
- `tsconfig.base.json` uses `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` and `verbatimModuleSyntax`. Expect typing friction with Puck generics. No `any` is allowed.

## 8. Repository constraints for the spike

- **Location:** `packages/sections` is a placeholder for P1-06. Spike sections live in `apps/studio/app/spikes/puck-rtl/` as plain React with no Puck imports, and are marked throwaway.
- **Shared types:** use `Localized`, `directionOf` and `pickLocalized` from `@alahillah/i18n`.
- **Lint:**
  - `alahillah/no-physical-direction-classes` is an error;
  - no `any`;
  - no empty `catch`;
  - no physical inline styles;
  - wrap phones and prices in `<bdi>`;
  - no `tracking-*` on Arabic;
  - no hard-coded UI strings, so the spike chrome uses a small local `{ en, ar }` message map until next-intl arrives in P1-03.
- **Unit tests:** add `"test": "vitest run"` and `vitest: "catalog:"` to `apps/studio`. A small `vitest.config.ts` limits Vitest to `*.test.ts(x)`, so Playwright's `e2e/*.spec.ts` isn't picked up.
- **Playwright:** P1-01 owns the shared setup (preset in `packages/config/playwright/`, four EN/AR projects, Docker baselines, CI). The spike adds only `apps/studio/playwright.config.ts`, `apps/studio/e2e/puck-rtl.spec.ts` and an `e2e` script, using the names P1-01 uses.
  - `@playwright/test` 1.63.0 is still the latest and has no install scripts, so it needs no `allowBuilds` entry.
  - Browsers are installed manually once (`pnpm --filter @alahillah/studio exec playwright install chromium`).
  - `pnpm verify` doesn't run e2e.
- **Vitest:** 5.0.3 is out, but the catalog pins 5.0.2. Keep it; bumping is a separate change.

## 9. Spike findings (2026-09-30)

Run in the studio at `/spikes/puck-rtl?approach=a|b` (Chrome, Puck 0.23.0, Next.js 16.3.7). "Automated" means driven through the browser with the result read from the DOM and the stored-document panel. "Manual" means a synthetic event could not prove it, so a human must confirm it with a real mouse, keyboard and Arabic keyboard layout.

| Test case                                        | A: custom `{en, ar}` field                                                                                                                                                                                                                                                                                                    | B: projection                                                                                                                                                                                                                                                                      |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Drag-and-drop reorder in RTL                     | ✅ Canvas: moved FAQ above Hero with `dir="rtl"`; both languages kept. ⚠️ Sidebar list and outline: **manual** (synthetic drags are unreliable)                                                                                                                                                                               | Same canvas code path as A. ⚠️ **Manual** for sidebar list and outline. Reordering array items is covered by the `merge()` unit test (matched by item `id`)                                                                                                                        |
| Inline editing of Arabic text                    | ❌ Not available for plain text: the custom field stores `{en, ar}`, and Puck's inline editing writes one string. ❌ **Rich text nested in an object** (`items[].answer.ar`, `contentEditable: true`): canvas shows the edit, but it **never reaches Puck's data** (lost silently, even after blur). Candidate upstream issue | ✅ Typed Arabic into the heading on the canvas (`contenteditable="plaintext-only"`); canvas, sidebar and stored `ar` updated; `en` unchanged. ✅ Rich text on the canvas: `direction: rtl`, edits merged into `ar` only                                                            |
| Rich text with mixed Arabic, English and numbers | ⚠️ Sidebar editor is `direction: ltr` for the Arabic answer (Puck sets no `dir`). ⚠️ Bidi (both approaches): a phone number `+971 4 123 4567` inside an Arabic paragraph **renders reversed** (`+971` right of `4567`). This is standard Unicode bidi, not a Puck bug; the Hero's `<bdi dir="ltr">` phone renders correctly   | ✅ Paste of Arabic + `Apple Pay` + `050 123 4567` + `AED 99` into the canvas answer stored correctly in `ar`. ⚠️ Same bidi reversal for phone numbers as A. Pasted `text-align:left` was dropped when pasted into an existing paragraph; pasting as a new block (#1848) not tested |
| Undo/redo                                        | ✅ Undo reverts a whole typing burst in `ar`; redo restores it; `en` untouched. History spans locale switches (no remount)                                                                                                                                                                                                    | ✅ Within one locale. ⚠️ **Undo history resets on every locale switch** (remount by design, section 6); undo is disabled right after a switch                                                                                                                                      |
| Switching locale mid-edit without data loss      | ✅ Trivial: data is never projected                                                                                                                                                                                                                                                                                           | ✅ Edited `ar`, switched to EN and back: `ar` edit kept, `en` intact. Canvas `lang`/`dir` follow every switch (after the fix below)                                                                                                                                                |
| Preview widths 360/768/1280                      | ✅ No horizontal overflow; `dir="rtl"` kept at every width                                                                                                                                                                                                                                                                    | ✅ Same; at 768 and 1280 the first card sits on the right (RTL grid order)                                                                                                                                                                                                         |
| Copy/paste of Arabic text                        | ✅ Rich text via clipboard event (sidebar path). ⚠️ Keyboard Cmd+C / Cmd+V: **manual** (the automated browser has no clipboard access)                                                                                                                                                                                        | ✅ Rich text via clipboard event on the canvas. ⚠️ Keyboard Cmd+C / Cmd+V: **manual**                                                                                                                                                                                              |

**Other findings**

1. **Canvas direction reset (fixed in the spike).** Because of `CopyHostStyles` (section 3), the iframe `<html>` got the studio's `lang="en" dir="ltr"` after every remount. That was invisible in A and broke every locale switch in B. Fix in `locale-context.tsx`: a wrapper element with `lang`/`dir` (drag-and-drop reads the nearest ancestor's `dir`) plus a `MutationObserver` that re-applies `lang`/`dir` on `<html>`. P1-09 must keep this.
2. **Custom field labels.** Puck does not render the `label` of a `custom` field, so "Title" and "Subtitle" are missing in A. A custom field must draw its own label (Puck exports `FieldLabel`).
3. **Standard sidebar fields have no `dir`.** In B, the "Page title" input shows Arabic left-aligned. Fix: `overrides.fieldTypes` (or a CSS rule) to set `dir` from the active locale on text, textarea and rich-text fields.
4. **Array item summaries** in A show English while editing Arabic (`getItemSummary` sees `{en, ar}`); use the active locale.
5. **Duplicated array items share an `id`** in A (Puck copies the item). `merge()` in B re-ids duplicates; A would need the same.
6. **New components** get the other language empty in B (`merge()` stores `{ [other]: "" }`). With "missing Arabic hides the item", that is the correct default, but the editor should flag missing translations.
7. **No console errors** from the app during manual use. The only errors seen came from synthetic pointer events injected by the test harness.
8. **Automated smoke test: 7 passed (2026-10-01).** `apps/studio/e2e/puck-rtl.spec.ts`, run with `pnpm --filter @alahillah/studio e2e` after a one-time `playwright install chromium`.
   - **Both windows (360 and 1280 px), A and B:** the EN → AR → EN switch, `lang`/`dir` on the canvas, the phone `<bdi dir="ltr">`, no horizontal overflow, and no language dropped from the stored document.
   - **1280 px window only** (tagged `@desktop-only`), because they use editor controls Puck hides in a 360 px window (see 12):
     - no overflow with the Arabic canvas at each preview width (360/768/1280);
     - an Arabic edit in B changes `ar` only.
   - **It runs against a production build on port 3110, never the dev server.** On a cold start, Turbopack's hot reload reloaded the page mid-test (`net::ERR_ABORTED`, "deleted by an HMR update"), so every test failed until the server settled. `next` is called directly, because the stop signal didn't reach `next start` through `pnpm exec`, and the run never exited. P1-01 should keep both choices.
9. **Missing Arabic** is shown as an empty item in the editor (no English fallback, which is correct). The spike has no published render, so the "missing Arabic hides the item" rule (CLAUDE.md rule 3) is not demonstrated here. It belongs to the renderer (P1-10) and to the editor's missing-translation flag (ADR-0010 condition 5).
10. **Switching language right after typing rich text** could cancel Puck's 50 ms debounced update when B remounts. The spike now blurs the canvas and waits 250 ms before switching, and projects from the latest stored document. The automated check of this case is **manual**: type in the Arabic FAQ answer and switch immediately.
11. **Code review fixes to `merge()`** (each has a regression test; 20 unit tests in total):
    - array items without an `id` kept the other language only by accident; they now match by position and get no ids added;
    - components with a repeated id (hand-edited JSON) no longer leak text into each other;
    - a stored value that isn't `{en, ar}` is kept unless edited;
    - slot entries that aren't valid components are kept instead of dropped.

12. **Puck folds its editor chrome in narrow windows.** At a 360 px browser width, the header actions (including our EN/AR switch) move behind a "Toggle menu bar" button, and the preview-width buttons and fields sidebar are hidden. The studio is a laptop tool, so this is acceptable; the 360 px rule for content is covered by the 360 px canvas preview.

**Screenshots**

- Approach A, Arabic canvas, right-to-left layout: ![A, Arabic canvas](assets/p0-01/a-arabic-canvas-rtl.jpg)
- Approach A, two-language fields with the "EN:" reference line (the custom field's own label is missing, finding 2): ![A, bilingual fields](assets/p0-01/a-bilingual-fields.jpg)
- Approach B, a standard sidebar field showing Arabic left-aligned with no `dir` (finding 3): ![B, sidebar field](assets/p0-01/b-sidebar-field-no-dir.jpg)

## 10. Corrections to `notes/visual_editor_libraries.md`

- PR #1718 was created 2026-07-02 and **merged 2026-07-13** (not closed 07-02).
- PR #1735 was created 2026-07-10 and closed 2026-08-07 in favor of **#1783 (merged)**.
- Open issues: 178 (search) or 203 (API, which counts PRs), not 199.

## Sources

- Package: `@puckeditor/core@0.23.0` tarball (`package.json`, `dist/actions-DA1J5F56.d.ts`, `dist/index-DIZKfHDN.d.ts`, `dist/rsc.d.ts`, `dist/walk-tree-DbY5zG2K.d.ts`, `dist/chunk-55V3NZVF.mjs`, `dist/chunk-Z2MS6UIF.mjs`, `dist/Editor-44C53YAG.mjs`, `dist/Render-DQXAYUBI.mjs`)
- Puck docs: https://puckeditor.com/docs (pages listed in section 2), https://puckeditor.com/docs/integrating-puck/localization, https://puckeditor.com/docs/integrating-puck/rich-text-editing
- GitHub: https://github.com/puckeditor/puck: PRs #861, #1718, #1734, #1735, #1777, #1783, #1842; issues #529, #595, #844, #1134, #1277, #1316, #1529, #1617, #1642, #1736, #1745, #1773, #1782, #1785, #1794, #1797, #1800, #1829, #1836, #1846, #1848, #1849; Discussion #190; `CHANGELOG.md`; `recipes/next`; release v0.23.0
- Next.js 16.3.7 bundled docs: `apps/studio/node_modules/next/dist/docs/01-app/` (getting-started/05, getting-started/11, guides/lazy-loading, api-reference route segment config)
- Playwright: https://playwright.dev/docs/test-webserver
- npm registry: `@puckeditor/core`, `@playwright/test`, `vitest`
