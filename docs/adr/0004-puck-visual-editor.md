# ADR-0004: Puck as the section-based visual editor

- **Status:** Accepted (subject to the P0-01 Arabic/RTL spike)
- **Date:** 2026-09-29
- **Evidence:** research report §B; `docs/research/notes/visual_editor_libraries.md`

## Context

We need a section-based editor that embeds in a React/Next.js app, stores pages as JSON we own, and works for Arabic.

## Options considered

- **Puck (MIT, 0.23):** typed components, slots, inline editing, outline reorder, RSC `<Render>`, a UI dictionary, and prior RTL fixes. Pre-1.0, with one lead maintainer.
- **ChaiBuilder core:** small vendor, key features paid, no RTL evidence.
- **GrapesJS:** mature but not React-native; the polished UI is a paid SDK.
- **Ruled out:** Craft.js and Easyblocks (dormant), Builder.io and Makeswift (closed), Plasmic and Webstudio (AGPL, heavy).

## Decision

Puck, with the exact version pinned. Section components stay plain React (no Puck imports) so the renderer never depends on Puck internals.

## Consequences

- We build storage, versioning and bilingual editing ourselves.
- If P0-01 finds blocking RTL problems, revisit this ADR before Phase 1.
