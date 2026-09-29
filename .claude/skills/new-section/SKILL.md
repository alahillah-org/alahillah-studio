---
name: new-section
description: Add a new website section component (or a new major version of one) to packages/sections following the section contract and versioning policy. Use when creating or redesigning a section such as Hero, ServicesGrid or Gallery.
argument-hint: "[SectionName] [short description]"
disable-model-invocation: true
---

# New section: $ARGUMENTS

Read `.claude/rules/sections.md` and plan §13.2–13.3 first.

## Decide the change type

- **Brand-new section:** start at `_v: 1`.
- **Redesign of an existing section:** register a new component (`HeroV2`) next to the old one. Keep rendering the old one, hide it from the palette, and add an "Upgrade section" mapping. Never change how existing saved sites look.
- **Prop rename or reshape without a visual change:** bump `_v` and add a pure upgrade function N → N+1.
- **Only a new optional prop or variant:** keep `_v`, and make the default reproduce today's look exactly.

## Build (each item is required)

1. A component in `packages/sections/src/<name>/`: plain React + Tailwind, no Puck imports inside render code, logical classes only, and works with `dir="rtl"`.
2. A Zod props schema. Every text prop is `{ en, ar }` (Localized). Images are photo references, never URLs typed by users.
3. The Puck field config, with variants as `select`/`radio` fields.
4. Defaults that render a complete, good-looking section in both languages.
5. `requiresModules`, if the section depends on a module.
6. Upgrade functions (pure, with unit tests) when `_v` changes.
7. Registration in the section registry and the section gallery page.
8. Tests:
   - schema tests (valid and invalid props);
   - upgrade tests;
   - Playwright screenshots in EN/AR × mobile/desktop in the gallery;
   - an assertion of no horizontal overflow.
9. Run `pnpm verify`. Run the `rtl-i18n-reviewer` agent, and the `code-reviewer` agent.
