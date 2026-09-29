# P1-03 · i18n, RTL and shared UI kit

| Field           | Value                            |
| --------------- | -------------------------------- |
| Phase           | 1                                |
| Depends on      | P1-01                            |
| Suggested model | Sonnet                           |
| Size            | M                                |
| Plan references | §7, §22                          |
| ADRs            | ADR-0007                         |
| Reviewers       | rtl-i18n-reviewer, code-reviewer |

## Goal

Every app shares one correct setup for English/Arabic messages, text direction, fonts and accessible UI components that work in RTL out of the box.

## Research first

- [ ] next-intl 4 (add it to the catalog) with Next.js 16.3:
  - App Router with a `[locale]` segment;
  - **static rendering and `output: 'export'`** (site-renderer);
  - `generateStaticParams`;
  - root params (`next/root-params`) vs `setRequestLocale`;
  - message loading;
  - type-safe keys.
    Read the next-intl docs and `node_modules/next/dist/docs/`.
- [ ] `use-intl` for the Vite portal.
- [ ] shadcn/ui CLI (current version):
  - monorepo setup (`packages/ui`);
  - the Tailwind v4 config;
  - **`rtl: true` / `migrate rtl`** (January 2026 changelog);
  - the components list.
    Radix `DirectionProvider`.
- [ ] Fonts:
  - approved pairs (plan §22): Alexandria + Noto Kufi Arabic + Inter; IBM Plex Sans Arabic + IBM Plex Sans; Cairo; Readex Pro;
  - check variable-font availability and subsets;
  - self-hosting via `next/font/google` in static export vs `@fontsource`;
  - licenses (OFL).

## Requirements

### Must

- `packages/i18n`:
  - message catalogs `messages/{en,ar}/{common,portal,studio,site}.json`;
  - a **parity test** (every key exists in both languages, no empty strings);
  - typed message keys;
  - existing formatters (keep their tests).
- next-intl wiring pattern for `apps/site-renderer` (static) and `apps/studio`; `use-intl` for `apps/portal`. The locale sets `<html lang dir>`.
- `packages/ui`:
  - shadcn/ui initialized for the monorepo with RTL enabled;
  - `DirectionProvider` wrapper;
  - base components (Button, Input, Textarea, Select, Checkbox, Switch, Dialog, Sheet, Tabs, Toast/Sonner, Form field with label and error, Badge, Card, Table);
  - a `Bdi` helper component;
  - an icon convention (flip directional icons with `rtl:rotate-180`).
- Font pairs as a typed registry (`fontPairs`) usable by theme tokens (P1-02) and the renderer. Self-hosted, with Arabic + Latin subsets.
- A dev gallery page in the studio (`/dev/ui`) showing every component in EN and AR side by side.

### Must not

- No physical direction classes (lint enforces this). No hard-coded UI strings.

## Deliverables

- `packages/i18n/messages/**`, `packages/ui/src/**`, font registry, studio `/dev/ui`, wiring in the three apps.

## Acceptance criteria

1. The parity test fails when a key is missing in `ar` (proven by a fixture) and passes on the real catalogs.
2. The site-renderer static build outputs `/en/` and `/ar/` with correct `lang`/`dir`, and the Arabic font is applied on `/ar/`.
3. `/dev/ui` Playwright screenshots in EN/AR × mobile/desktop. Dialogs, sheets and toasts open from the correct side in RTL, and there's no overflow.
4. Keyboard navigation and focus are visible on all components (accessibility check with `@axe-core/playwright` if research confirms it fits; record in the research note).
5. `pnpm verify` passes. The rtl-i18n-reviewer says "Ready".

## Tests to write

- Unit: parity, formatters. E2E: `/dev/ui` screenshots and direction assertions.

## Out of scope

- Website sections (P1-06), portal screens (P1-14).
