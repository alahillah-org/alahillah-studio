# P1-19 research: curated icons and new theme tokens (P1-19)

Date: 2026-10-13 · Installed versions: lucide-react@1.50.0 (ISC; pnpm-workspace.yaml:50), tailwindcss@4.3.3, next@16.3.8, zod (repo uses `.exactOptional()`)

## Summary (what to do)

- **Icons: a static map of named imports**, in one file with no `"use client"`, imported only by server components. Never use `DynamicIcon` or `lucide-react/dynamic`. Store the icon name as a closed Zod enum (`z.enum(ICON_NAMES)`) in section props.
- **Cost is small**: 47 candidate icons carry about 9 KB of raw path data (about 6 KB gzipped, measured below). From a server component the icon data goes into the page's RSC payload only for icons actually used on that page, not the whole map. The map matters only if a client component imports it. `mobile-menu.tsx`, `carousel.tsx` and `lightbox.tsx` are the client files today; keep the map out of them.
- **Flip flag per icon**: put `flip: boolean` in the map. Only arrows, chevrons, "send" and the truck flip. Reuse the existing class. Note the repo has two conventions (see Conflicts).
- **Theme tokens: optional fields with no `tokenSchemaVersion` bump.** Add `buttonStyle`, `density`, `shadow` (and `cardStyle`) to `themeValues` with `.exactOptional()`. Do not store defaults. `themeToCssVariables` emits a variable for a new token **only when it is set**. Sites with the tokens unset then produce the same `cssVariables` and the same snapshot bytes as today. Put the default values in the shared CSS (`:root`) so sections can use plain `py-(--section-py)`.
- **No file-format upgrade is needed.** `FILE_UPGRADES` is empty, `SITE_SCHEMA_VERSION` is 1, and the theme schema is a strictObject, so unknown keys are rejected but missing optional keys pass. Adding optional keys is a minor change under ADR-0009.
- **Tailwind 4.3.3 compiles all the needed utilities** (verified by running the compiler): `py-(--section-py)`, `sm:py-(--section-py-sm)`, `shadow-(--card-shadow)`, `rounded-(--btn-radius)`, `bg-[color-mix(in_oklab,var(--color-primary)_6%,white)]`, `bg-linear-to-b from-[color-mix(...)]`.

## Verified facts

### Icons

- Fact: lucide-react 1.50.0 is `sideEffects: false`, with ESM at `dist/esm/icons/<name>.mjs`; each icon is a small module (`sparkles` 967 B, `shield-check` 755 B, `wrench` 711 B source including the licence header and sourcemap comment). Source: `packages/sections/node_modules/lucide-react/package.json` (lines 26-29), `dist/esm/icons/shield-check.mjs`.
- Fact: each icon file is `createLucideIcon({name, size, node})`. `createLucideIcon.mjs` and `Icon.mjs` carry the `"use client"` directive; the individual icon files do not. So an icon used from a server component renders on the server (HTML in the static export), and the shared `Icon` client chunk is the same one the sections already use (`ArrowRight`, `Star`, `MessageCircle` and others in `packages/sections/src`). Source: `dist/esm/Icon.mjs:2`, `dist/esm/createLucideIcon.mjs`. Inference (from RSC rules, not measured in this repo): props to the client `Icon` are serialized per rendered icon, so unused map entries should not reach the client from a server file. Verify with a build: compare `.next`/`out` JS size before and after adding the map.
- Fact: `DynamicIcon` is a `"use client"` component. It calls `dynamicIconImports[name]()` (a dynamic `import()` per icon) inside `useEffect` and renders `null` until it resolves. It creates one lazy chunk per icon (about 1,700 files in `dynamicIconImports`) and loads them at runtime in the browser. It would render nothing in the static HTML. Do not use it. Source: `dist/esm/DynamicIcon.mjs`, `dist/esm/dynamicIconImports.mjs`.
- Measured (scratchpad script over the installed package): 47 of 48 candidate names exist (`tooth` does not exist; no dental icon of that name). Path data is about 9.2 KB raw for 47 icons, which is about 200 B per icon on average (some icons are larger). Gzipped separately 6.5 KB; together it would be smaller. A 40-icon map is therefore about 8 KB raw / under 6 KB gzipped if (and only if) it all reaches the client. The measurement regex missed the data of a few icons (for example `stethoscope`), so treat it as a lower bound: budget about 300 B each, about 12 KB raw for 40.
- Fact: the repo's current icon use is named imports from `lucide-react` (`packages/sections/src/core/action.tsx:5`, `testimonials/component.tsx:2`, `faq/component.tsx:1` and others). Client components in sections: `gallery/lightbox.tsx`, `gallery/carousel.tsx`, `hours-contact-map/map-embed.tsx`, `contact-form/form-client.tsx`, `header/mobile-menu.tsx` (grep `"use client"`).
- Fact: the flip convention in `@alahillah/ui` is `FLIP_IN_RTL = "rtl:rotate-180"` (`packages/ui/src/lib/icons.ts:8`, `packages/ui/README.md:29`). Sections use `rtl:-scale-x-100` instead (`core/ui.tsx:160`, `services-grid/component.tsx:81`, `gallery/*.tsx`), and the test checks that class (`core/action.test.tsx:84`).

### Proposed curated set (40 icons; `flip` column; all verified to exist in 1.50.0 except where marked)

Icon names are the stored values (kebab-case lucide names).

| Group              | Names (flip = false unless noted)                                                                                                        |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Quality and trust  | `sparkles`, `shield-check`, `badge-check`, `award`, `star`, `thumbs-up`, `heart-handshake`, `circle-check`, `smile`                      |
| Time and service   | `clock`, `calendar-check`, `headset`, `zap`, `package`, `users`, `languages`                                                             |
| Repairs            | `wrench`, `hammer`, `plug-zap`, `lightbulb`, `key-round`, `snowflake`, `thermometer`, `paint-roller`                                     |
| Cleaning           | `spray-can`, `brush-cleaning`, `droplets`, `wind`, `leaf`, `house`, `building-2`                                                         |
| Clinics and salons | `stethoscope`, `heart-pulse`, `syringe`, `scissors`, `flower-2`, `sun`                                                                   |
| Contact            | `phone`, `mail`, `map-pin`, `message-circle`                                                                                             |
| Directional        | `arrow-right` (flip), `arrow-left` (flip), `chevron-right` (flip), `send` (flip: the plane points right), `truck` (flip: it faces right) |

Notes: `arrow-right`/`arrow-left`/`chevron-*` are for "go/next/back" meanings only; flipping them makes them point the other way in Arabic. `phone`, `star`, `clock`, `map-pin`, `check` and `quote` do not flip (clock hands are universal; a mirrored handset is not standard practice, and Material's RTL guidance leaves phone un-mirrored; this is background knowledge, unverified here). The count above is 45 names; drop `sun`, `thermometer`, `wind`, `languages`, `syringe` to reach 40. The product owner should confirm the final list.

### Theme tokens

- Fact: `themeValues` is `z.strictObject({primary, accent, fontPair, radius})` with a contrast `superRefine`; `theme` wraps it with `tokenSchemaVersion: z.literal(1)` and `preset`. `THEME_PRESETS` is `satisfies Record<string, ThemeValues>`. Source: `packages/engine/src/theme.ts:5`, `:139-150`, `:158-180`. `RADII` maps `sharp/rounded/pill` to `0/0.5rem/9999px` (`:112`).
- Fact: `themeToCssVariables(values)` returns a fixed-order record (`--color-*`, `--radius`, `--font-pair`, font variables, `--text-scale-ar`) (`theme.ts:183-194`). It is used in three places: the snapshot builder (`packages/engine/src/snapshot.ts:469`, stored as `site.theme.cssVariables`), the snapshot schema check (`packages/engine/src/snapshot-schema.ts:98-105`, which rejects a snapshot whose `cssVariables` differ from `themeToCssVariables(values)`, so the function is the single source of truth and arbitrary CSS cannot be injected), and the studio canvas (`apps/studio/components/editor/editor.tsx:359`). The renderer puts `snapshot.site.theme.cssVariables` into the `<html style>` (`apps/site-renderer/app/[locale]/layout.tsx:34-37`).
- Fact: **adding always-emitted defaults changes the snapshot bytes** of every site (the `cssVariables` object is serialized by `canonicalJson`; `apps/site-renderer/fixtures/sample-snapshot.json:1711-1722` shows the current list) and the `<html style>` attribute in every page. Emitting only when set keeps both identical.
- Fact: `FILE_UPGRADES` is an empty `Map` (`packages/engine/src/upgrades.ts:21`); the loader runs Puck migrate, then file upgrades, then section upgrades, then Zod, in memory only (`docs/adr/0009-section-versioning-policy.md`). ADR-0009: a new optional prop or variant whose default reproduces the old look is a minor change. A strict schema still accepts files that omit an optional key.
- Fact: `sites/alahillah/site.json:66-75` stores the theme as `{preset, tokenSchemaVersion: 1, values: {accent, fontPair, primary, radius}}`; it keeps validating after the change and stays byte-identical on disk.
- Fact: `.exactOptional()` is the repo's pattern for keys that may be absent but not `undefined` (`packages/data/src/schemas.ts:55-56`, `:97-104`; `packages/engine/src/schemas.ts:160`).
- Fact: sections today use `rounded-(--radius)` everywhere, `py-14 sm:py-20` in `SectionShell` (`core/ui.tsx:47`), `ActionLink` base classes with `rounded-(--radius)` (`core/ui.tsx:150`), a `TONES.tint` of `bg-[color-mix(in_oklab,var(--color-primary)_6%,white)]` (`core/ui.tsx:16`), and `shadow-sm` on `about` cards and form cards. Card grids are fixed `lg:grid-cols-3/4` (`services-grid/component.tsx:48`, `about/component.tsx:34`, `testimonials/component.tsx:31`).

### Tailwind 4.3.3

- Fact (compiled with the installed `tailwindcss` `compile()` API on 2026-10-13): `py-(--section-py)` gives `padding-block: var(--section-py)`; `sm:py-(--section-py-sm)` gives it inside `@media (width >= 40rem)`; `shadow-(--card-shadow)` gives `--tw-shadow: var(--card-shadow)` plus the normal `box-shadow` composition (so `ring` still composes); `rounded-(--btn-radius)` gives `border-radius: var(--btn-radius)`; the `color-mix` arbitrary background gets a plain `var(--color-primary)` fallback inside `@supports`-style output; `bg-linear-to-b` plus `from-[color-mix(...)]`/`to-white` produce an `in oklab` gradient. All of these are logical or direction-free (`padding-block`, `border-radius`). Source: local compile; syntax `(--var)` is already in use (`rounded-(--radius)`).
- Fact: the site renderer scans sections with `@source "../../../packages/sections/src"` (`apps/site-renderer/app/globals.css:6`), so any class written in a section file is generated. A class built from string pieces (`py-${x}`) is not found; write whole class names in lookup tables, as `TONES` and `ACTIONS` do.

## Recommended approach

### Enums and variables (all optional; unset emits nothing)

| Token (`values.`) | Enum                             | Variables emitted when set                                                                                                                                                                          | Default (what today's look is, from `:root` CSS)                               |
| ----------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `buttonStyle`     | `solid`, `pill`, `square`        | `--btn-radius` (`var(--radius)` for `solid`, `9999px` for `pill`, `0` for `square`); `--btn-outline-width` (`2px` for all; keep a hook for a thin variant later)                                    | `--btn-radius: var(--radius)`                                                  |
| `density`         | `compact`, `comfortable`, `airy` | `--section-py` and `--section-py-sm` (compact `2.5rem`/`3.5rem`; comfortable `3.5rem`/`5rem`; airy `5rem`/`7rem`); optionally `--grid-gap` (`1rem`/`1.5rem`/`2rem`)                                 | `comfortable` = `3.5rem`/`5rem` (equals `py-14 sm:py-20`); gap `1.5rem`        |
| `shadow`          | `none`, `soft`, `raised`         | `--card-shadow` (`none`; `0 1px 2px 0 rgb(0 0 0 / 0.05)` = Tailwind `shadow-sm`; `0 10px 24px -8px rgb(15 23 42 / 0.18)`)                                                                           | `soft`-equivalent where cards use `shadow-sm` today; for outlined cards `none` |
| `cardStyle`       | `outlined`, `elevated`           | Not a variable: it is a per-section/site class choice. Prefer a section prop `cardStyle` (default `outlined`) that applies `shadow-(--card-shadow)` when `elevated`. A site-wide token adds little. | n/a                                                                            |

Keep the numbers the single source in `theme.ts` (like `RADII`) as `BUTTON_STYLES`, `DENSITIES`, `SHADOWS` records, and have `themeToCssVariables` append the new variables after the existing ones, only for keys present. Shadow colours are neutral slate/black, not brand colours, so no new contrast rule; contrast checks are unaffected because none of these tokens changes a text/background pair (button fills still come from primary/accent). Re-check contrast only for new section backgrounds (tint, gradient, hero overlay).

Default values live in `packages/ui` CSS (`@alahillah/ui/fonts/typography.css` is already imported by the renderer and presumably the studio canvas; add a small `tokens.css` next to it with `:root { --btn-radius: var(--radius); --section-py: 3.5rem; --section-py-sm: 5rem; --card-shadow: ...; }`). The inline `<html style>` overrides `:root`. Check that the studio canvas imports the same CSS (unverified).

### Sections

```tsx
// SectionShell: was "py-14 sm:py-20"
className={cx(TONES[tone], "py-(--section-py) sm:py-(--section-py-sm)", className)}
// ActionLink: was rounded-(--radius)
"rounded-(--btn-radius)"
// elevated card
"rounded-(--radius) bg-white shadow-(--card-shadow)"
// soft gradient background from theme colours only
"bg-linear-to-b from-[color-mix(in_oklab,var(--color-primary)_8%,white)] to-white"
```

Class strings change, but the computed styles stay the same with the defaults. If the P1-19 rule "render byte-identically" means HTML bytes, then it cannot hold for any change to the shared class names; say so in the plan, and rely on the P1-16 screenshot comparison for "unchanged look". If HTML bytes must match, keep the old classes when the new prop is unset (the shell can take `density` only via CSS vars, so it cannot know; this is a reason to accept the class change). Raise this with the owner.

### Icons

```tsx
// packages/sections/src/core/icons.ts  (no "use client")
import { Sparkles, ShieldCheck, Clock, Wrench, ArrowRight /* ... */ } from "lucide-react";
export const ICONS = {
  sparkles: { Icon: Sparkles, flip: false },
  "shield-check": { Icon: ShieldCheck, flip: false },
  "arrow-right": { Icon: ArrowRight, flip: true },
  // ...
} as const;
export const ICON_NAMES = Object.keys(ICONS) as [keyof typeof ICONS, ...(keyof typeof ICONS)[]];
// props schema: icon: z.enum(ICON_NAMES).exactOptional()
// render: <Icon aria-hidden className={cx("size-6 shrink-0", flip && "rtl:-scale-x-100")} />
```

The Puck field is a `select` built from `ICON_NAMES`, with the labels in the i18n messages (EN/AR). Add a unit test that every name in `ICON_NAMES` resolves, and a test that `flip` is true only for the directional list. The enum is append-only (stored in files); removing a name would break stored sites.

## Pitfalls / gotchas

- Importing the icon map from a client component (`mobile-menu`, `carousel`, `lightbox`, `form-client`) sends all icon data to the browser. Put the lookup in server components only, or pass the resolved element as `children` from a server parent.
- `import * as icons from "lucide-react"` or a computed `icons[name]` lookup pulls in the whole library (about 1,700 icons). Always use named imports.
- Do not emit defaults into `cssVariables`: the snapshot and the schema check would change for all sites, and the fixture `sample-snapshot.json` and its tests would need regenerating. If tokens ever must be emitted always, bump `SNAPSHOT_VERSION` (now 3).
- Responsive padding cannot be a single inline custom property (inline style has no media queries), hence the pair `--section-py` / `--section-py-sm`.
- `shadow-(--card-shadow)` works with `none` (box-shadow `none` as a custom property value inside `--tw-shadow` is valid; verify visually, unverified in a browser).
- Sections use `rtl:-scale-x-100` while `@alahillah/ui` documents `rtl:rotate-180`. For `arrow-up-right` the two differ: rotate-180 points down-left. Use scale-x for diagonal icons.
- An unknown icon name in a stored file must fail validation (closed enum), never render nothing silently.
- Presets: `THEME_PRESETS` keep their values; do not add the new tokens to existing presets, or "Use template" for old presets would restyle. New templates may set them explicitly in their own `site.json`.

## Conflicts and unverified items

- Conflict: icon flip class, `FLIP_IN_RTL` (`rtl:rotate-180`, `packages/ui`) versus `rtl:-scale-x-100` (sections). Pick one for sections; recommendation is `rtl:-scale-x-100`, as the existing sections and the test at `core/action.test.tsx:84` already use it.
- Unverified: the exact client-bundle effect of the 40-icon map in the Next 16.3.8 export (measure `out/_next/static` before and after; compare with the P1-10 budget).
- Unverified: whether the studio canvas loads the same default CSS file as the renderer; confirm before moving defaults out of `themeToCssVariables`.
- Unverified: font/phone mirroring guidance (background knowledge only).
- Open: final icon list (owner to confirm); whether `cardStyle` should also be a site token; whether the "byte-identical render" requirement means HTML bytes or look.
- Licence/maintenance: lucide-react is ISC (exception approved 2026-10-04 in `pnpm-workspace.yaml`). No new dependency is needed. Advisories for 1.50.0 were not checked here (run `npm audit` / check GitHub advisories).

## Sources

- `/Users/mayphoowai/git-projects/alahillah-studio/packages/engine/src/theme.ts`, `upgrades.ts`, `snapshot.ts:469`, `snapshot-schema.ts:98`
- `/Users/mayphoowai/git-projects/alahillah-studio/docs/adr/0009-section-versioning-policy.md`
- `/Users/mayphoowai/git-projects/alahillah-studio/apps/site-renderer/app/[locale]/layout.tsx`, `globals.css`, `fixtures/sample-snapshot.json`
- `/Users/mayphoowai/git-projects/alahillah-studio/apps/studio/components/editor/editor.tsx:359`
- `/Users/mayphoowai/git-projects/alahillah-studio/packages/sections/src/core/ui.tsx`
- `/Users/mayphoowai/git-projects/alahillah-studio/packages/ui/README.md`, `packages/ui/src/lib/icons.ts`
- `packages/sections/node_modules/lucide-react/` (package.json, dist/esm/Icon.mjs, DynamicIcon.mjs, icons/*.mjs)
- Local Tailwind 4.3.3 compile of the utilities listed above (2026-10-13)
