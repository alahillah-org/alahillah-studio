# ADR-0007: Bilingual content model: one shared layout with {en, ar} text

- **Status:** Accepted (editor mechanics decided in P0-01)
- **Date:** 2026-09-29
- **Evidence:** research report §G; `docs/research/notes/arabic_rtl_i18n.md`

## Context

Every site is English + Arabic with right-to-left layout. Templates are "same structure, different words".

## Decision

- One section tree per page. Every text prop is `{ "en": …, "ar": … }`. Per-language status, slug and SEO live in the page and site files.
- Missing Arabic hides the page or item. Never fall back to English on Arabic pages.
- Logical CSS only (lint-enforced). Formatting uses `ar-AE-u-nu-latn` (Western digits, Gregorian calendar) and Asia/Dubai.
- URLs: `/en/...` and `/ar/...`. Reciprocal `hreflang` for published locales plus `x-default`.

## Consequences

- Puck has no content localization. P0-01 compares a custom `{en, ar}` field with a single-language projection and records the choice in this ADR.
