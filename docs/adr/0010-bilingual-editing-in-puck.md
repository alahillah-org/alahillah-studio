# ADR-0010: Bilingual editing in Puck: one language at a time (projection)

- **Status:** Accepted
- **Date:** 2026-09-30 (proposed), 2026-10-01 (accepted)
- **Deciders:** May Phoo Wai, Muhammad Basith
- **Evidence:** [P0-01 research and spike findings](../research/2026-09-30-P0-01-puck-arabic-editing.md) (section 9); spike code in `apps/studio/app/spikes/puck-rtl/` and `apps/studio/lib/bilingual/`

## Context

ADR-0007 stores every text prop as `{ "en": …, "ar": … }` in one shared section tree. Puck 0.23 has no content localization, and its RTL support is partial and undocumented. P0-01 had to choose how staff edit both languages in Puck, and prove that Arabic editing works.

## Options considered

1. **A. Custom `{en, ar}` field.** Puck edits the stored document directly. Each text prop has an English input and an Arabic input (`dir="rtl"`) with an "EN: …" reference line.
   - Pros:
     - simplest data flow, with no conversion;
     - undo spans language switches;
     - both languages visible side by side for translation;
     - this is the maintainers' own suggestion (Discussion #190).
   - Cons:
     - **no inline editing on the canvas for plain text**;
     - inline rich text nested in an object field **loses edits silently** (spike finding);
     - the sidebar rich-text editor for Arabic is left-to-right;
     - every custom field must draw its own label;
     - item summaries and duplicate ids need extra code.
2. **B. Projection.** The stored document is projected to single-language props for the active locale. Puck edits normally, and a pure `merge()` writes changes back into that locale only. Puck remounts on each switch.
   - Pros:
     - **what-you-see-is-what-you-edit in the page's own language**;
     - inline editing of Arabic text and rich text on the canvas works;
     - normal Puck fields, so labels, summaries and rich text behave as documented;
     - `project()`/`merge()` are pure and covered by 20 unit tests (round trip, edits in one language never touch the other, reorder, duplicate, move into slot, nested arrays, items without ids, repeated ids, new components).
   - Cons:
     - **undo history resets on every language switch**;
     - no upstream precedent, so we own the pattern;
     - the bilingual schema must match the Puck config;
     - sidebar inputs need a `dir` override;
     - the editor remounts on each switch.

Shared to both, and not decided here:

- phone numbers and other LTR runs inside Arabic rich text reorder under the Unicode bidi algorithm;
- the canvas `lang`/`dir` must be enforced against Puck's `CopyHostStyles`.

## Decision

Use **approach B (projection)** for the studio editor, with these conditions:

1. Keep `project()` and `merge()` pure, in the studio, with tests for every schema feature (text, arrays by item `id`, slots, root).
2. **Derive the bilingual schema from the Puck config** (text, textarea and rich-text fields are localized; arrays and slots recurse), so the two can't drift.
3. Keep the canvas direction fix from the spike (wrapper `dir` + `MutationObserver` on the iframe `<html>`).
4. Set `dir` on sidebar text, textarea and rich-text fields from the active locale (`overrides.fieldTypes`).
5. Show the other language as a read-only reference next to each sidebar field, and flag missing translations (missing Arabic hides the item, per ADR-0007).
6. Accept the undo reset on language switch for now. Show a notice when switching that says edits are already saved in both languages, and revisit if staff find it painful.
7. Before remounting, flush pending edits (blur the canvas and wait for Puck's rich-text debounce), and project from the latest stored document.
8. Add a test that every localized field in the Puck config appears in the bilingual schema, until condition 2 makes it impossible to drift.
9. Before publishing, list every item with empty Arabic, because the live Arabic page hides it (ADR-0007).

ADR-0004 (Puck) stays valid. The spike found no RTL blocker in Puck, only issues we can work around.

## Consequences

- P1-09 (studio visual editor) reuses:
  - `lib/bilingual` (project/merge and tests);
  - `CanvasDocument` (canvas `lang`/`dir`);
  - the locale switch in `headerActions`;
  - the viewports.

  It adds items 2, 4 and 5 above.

- P1-06 (sections) keeps text props as `ReactNode`, because Puck turns inline-editable strings into elements.
- **Requirement before any rich-text section ships (P1-06):** left-to-right runs inside Arabic rich text must render in the right order. The spike showed `+971 4 123 4567` reversed in an Arabic paragraph.
  - The primary fix is automatic: wrap phone numbers, emails, URLs and `AED` amounts in `<bdi dir="ltr">` (or Unicode isolates U+2066/U+2069) at render time. The code path is shared by the canvas and the site renderer, so owners never need to remember a special mark.
  - A manual Tiptap mark is the fallback for edge cases such as SKUs.
  - Sanitize stored HTML so it allows `<bdi dir>`, and strips pasted `dir` and `text-align`.
  - Add a fixture test: an Arabic paragraph with a phone number, `AED 99` and an English brand name.
- Confirmed by hand by May Phoo Wai on 2026-10-01, before acceptance:
  - drag-and-drop in the sidebar list and outline;
  - keyboard copy/paste;
  - typing with a real Arabic keyboard layout (hotkey collisions, #1277 class);
  - typing in Arabic rich text and switching language immediately.
- The Playwright smoke test passes (7 tests, 2026-10-01; research note §9 item 8).
- The spike's editor chrome is English only. The Arabic chrome strings in `messages.ts` exist for parity, but were not exercised.
- Report upstream: inline rich text inside an object field doesn't update data (approach A path).
