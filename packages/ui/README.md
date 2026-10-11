# @alahillah/ui

Shared RTL-ready UI for the studio and the portal: shadcn/ui components on Radix, the font pair CSS, and (from P1-08) the catalog editors. Built by P1-03; evidence in `docs/research/2026-10-04-P1-03-*.md`.

## Using it in an app

```css
/* the app's global CSS */
@import "tailwindcss";
@import "@alahillah/ui/theme.css"; /* shadcn tokens; studio and portal only */
@import "@alahillah/ui/fonts/typography.css"; /* font stacks, Arabic size and line height */
```

```tsx
import "@alahillah/ui/fonts/alexandria-noto-kufi.css"; // one font pair, imported from JavaScript

<IntlProvider locale={intlLocale(locale)} messages={{ common, … }} timeZone="Asia/Dubai">
  <UiLocaleProvider locale={locale}>{children}</UiLocaleProvider>
</IntlProvider>;
```

- `<html lang dir>` comes from the locale. `UiLocaleProvider` gives Radix its direction (Radix never reads `<html dir>`; without it, Tabs and arrow keys are left-to-right) and gives `dir`/`lang` to dialogs, sheets and select lists, which render in a portal under `<body>`. Components throw without it.
- The kit translates its own labels ("Close", "Notifications") from the `common` namespace, so every app's provider must include `common`.
- Customer sites (site renderer) use only the fonts: `fonts/<pair>.css` and `fonts/typography.css`, not `theme.css` or the components.

## Conventions

- **Logical classes only.** `inset-s-*`/`inset-e-*`, `ms-`/`me-`, `ps-`/`pe-`, `text-start`. The lint rule rejects `left-*`, `ml-*`, … and the deprecated `start-*`/`end-*`.
- **Directional icons** (next/previous arrows and chevrons) take `className={FLIP_IN_RTL}` (`rtl:rotate-180`). Icons without a direction (check, close, chevron-down) never flip.
- **Mixed-direction text:** `<Bdi>` (default `dir="ltr"`) around phone numbers, emails and SKUs; `<Bdi dir="auto">` around names and `formatAed` prices, which carry their own direction marks.
- **Sheets** open from a logical side: `side="start" | "end" | "top" | "bottom"` (default `end`: right in English, left in Arabic). **Toasts** sit in the bottom inline-end corner.

## Catalog editors

`@alahillah/ui/catalog` holds the service and category editors and the photo picker shared by the studio (staff) and the portal (owners) (P1-08). Mount `<CatalogEditor client companyId />` inside a use-intl or next-intl provider with the `catalog` and `common` messages, a `<UiLocaleProvider>` and a `<Toaster>`. They edit data only, never design (ADR-0006). Writes save at once, with Undo on removal; photos are checked by their bytes (JPEG, PNG, WebP), resized to 2560 px at most and stored as WebP under `companies/<id>/`. RLS decides what a session may change.

## Font pairs

The registry is `FONT_PAIRS` in `@alahillah/engine` (theme tokens). Each id has `fonts/<id>.css`: Fontsource imports plus the `--font-*` variables that `fontPairCssVariables(id)` returns. `src/fonts.test.ts` fails when the two disagree (families, weights, Arabic and Latin coverage, variables). Add a pair in both places; ids are append-only.

## Adding or updating components

Generated with the pinned CLI (`shadcn` 4.21.1, style `radix-nova`, `rtl: true`) on 2026-10-04:

```bash
pnpm --filter @alahillah/ui exec shadcn add <component> --dry-run
```

Then run it without `--dry-run`, and redo the edits below. `add --overwrite` replaces them. The CLI adds `cn` and `next-themes` to `package.json`; remove both (we use `src/lib/utils.ts`). `components.json` needs the `./hooks/*` export even though there are no hooks yet. Never run `shadcn migrate rtl` on edited files.

Edits to the generated files:

1. `import { cn } from "cn"` → `@alahillah/ui/lib/utils` (clsx + tailwind-merge).
2. `direction.tsx` is ours (`UiLocaleProvider`, `useUiLocale`, `usePortalLocaleProps`), not the generated one, whose Radix types reject `dir`.
3. `dialog.tsx`, `sheet.tsx`, `select.tsx`: `*Content` gets `dir`/`lang` from `usePortalLocaleProps()`.
4. `dialog.tsx`, `sheet.tsx`: "Close" comes from `common.close`.
5. `sheet.tsx`: logical `side` (`start`/`end`) with `inset-s-0`/`inset-e-0`, `border-e`/`border-s`, `slide-in-from-start`/`-end`.
6. `start-*`/`end-*` → `inset-s-*`/`inset-e-*` (dialog, select, sheet, tabs).
7. `tabs.tsx`: `TabsContent` (focusable) gets a focus ring.
8. `sonner.tsx`: rewritten without `next-themes`; `dir`, position and labels from the locale.
9. `field.tsx`: `==` → `===` (lint).
10. `select.tsx`: `SelectItem` draws an outline on keyboard focus (the `bg-accent` tint alone is about 1.1:1); the `rtl:` popper offsets are removed, because Radix's `data-side` is physical.
11. `table.tsx`: the scroll container becomes a tab stop with a focus ring while the table is wider than it (axe `scrollable-region-focusable`).
12. `theme.css`: `--ring` darkened to oklch(0.205 0 0), so the 50% focus ring keeps 3:1 contrast on white; `--destructive` is Tailwind red-700, because red-600 text on its 10% tint measured below 4.5:1.
