---
paths:
  - "apps/**/*.tsx"
  - "apps/**/*.css"
  - "packages/ui/**"
  - "packages/sections/**/*.tsx"
  - "packages/notifications/**/*.tsx"
---

# UI, Arabic and RTL

- Use logical Tailwind classes only:
  - `ms-`/`me-`, `ps-`/`pe-`;
  - `inset-s-`/`inset-e-` (not `start-`/`end-`, which are deprecated in Tailwind 4.2+);
  - `text-start`/`text-end`, `rounded-s-`/`rounded-e-`, `border-s-`/`border-e-`, `float-start`/`float-end`.
    ESLint rule `alahillah/no-physical-direction-classes` enforces this. Use `rtl:` only for icons, transforms, gradients and background positions.
- No inline physical styles (`marginLeft`, `left`, `paddingRight`).
- Set `<html lang dir>` from the locale. Wrap Radix/shadcn trees in `UiLocaleProvider` from `@alahillah/ui` (Radix's direction, plus `dir`/`lang` for portalled content). Give carousels an explicit direction.
- `shadcn add` output needs the post-edits listed in `packages/ui/README.md` (logical Sheet sides, `inset-s-`/`inset-e-`, translated labels). Directional icons take `FLIP_IN_RTL`.
- **UI strings:**
  - never hard-code them; use i18n messages (next-intl or use-intl) with keys present in both `en` and `ar`;
  - content comes from `{ en, ar }` via `pickLocalized()`, and `null` means hide the item, never fall back to English.
- Format numbers, prices and dates only with `@alahillah/i18n` formatters (`ar-AE-u-nu-latn`, Asia/Dubai).
- Wrap phone numbers, emails, prices, SKUs and brand names in `<bdi>` or `dir="ltr"`.
- Fonts come from the approved pairs only. No `tracking-*` on Arabic text. Arabic line-height is about 1.6–1.8.
- Accessibility:
  - semantic headings;
  - labelled form fields;
  - visible focus;
  - `alt` text in both languages;
  - colour contrast AA.
- Every new screen or section is checked at 360px and 1280px in EN and AR.
