# Al Ahillah brand identity

Approved 2026-10-14. Replaces the P1-18 "Night gold" palette ([research note §6–7](../research/2026-10-13-P1-18-company-site.md)). The full presentation (concept, logo system, colour, shapes, mock-ups) is the design canvas "Al Ahillah Logo" in claude.ai.

## The idea: one letter, two languages

The symbol is **ة** (ta marbuta), the last letter of **الأهلّة**. It is drawn with exactly the same bowl as the **a** that begins **alahillah**: where the Arabic name ends, the English name begins. The two dots stand for two equal languages; the bowl's one square corner makes it a chat bubble, which suits a WhatsApp-first market.

Both logotypes are drawn, not typed. They share one 28-unit stroke, one baseline and the same bowl, and the Latin "a" and "l" join at the base the way Arabic letters join. The Arabic **ه** uses the Kufic two-counter initial form (as in the KufiStandardGK and Diwan Kufi fonts that ship with macOS).

## Files

| File                                 | Use                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------- |
| `svg/lockup-en-*.svg`                | **Primary:** symbol + alahillah. The website header, on every language    |
| `svg/lockup-horizontal-*.svg`        | Symbol, Latin and Arabic on one baseline: signage, letterhead, the office |
| `svg/lockup-stacked-*.svg`           | Square spaces: social profile headers, covers                             |
| `svg/lockup-ar-*.svg`                | Arabic-only layouts; the symbol sits on the right                         |
| `svg/wordmark-en-*`, `wordmark-ar-*` | The logotypes alone                                                       |
| `svg/symbol-{indigo,white,ink}.svg`  | The symbol from 48 px up                                                  |
| `svg/symbol-small-*.svg`             | The symbol from 16 to 47 px: bigger dots and a heavier stroke             |
| `svg/app-icon.svg`, `app-icon-ink`   | Rounded icons (indigo, or ink with a white symbol) for mock-ups           |
| `svg/app-icon-square.svg`, `avatar`  | Full-bleed square for app stores and maskable icons; circle for avatars   |
| `png/logo-header.png`                | `lockup-en-color` on a transparent 1640×400 canvas (see below)            |
| `png/app-icon-1024.png`              | Opaque, full-bleed (no alpha): app stores, the portal's maskable icon     |
| `png/avatar-640.png`                 | WhatsApp Business and social profile photos (cropped to a circle there)   |

Colour suffixes: `color` (indigo symbol, ink text), `indigo` (all indigo), `white` (on indigo, ink or photos), `ink` (one colour).

## Colour

| Name            | Hex       | Role                                                        |
| --------------- | --------- | ----------------------------------------------------------- |
| Electric Indigo | `#3D2BFF` | The signature: symbol, buttons, links. White on it is 7.0:1 |
| Ink             | `#0F0E1A` | Logotype, text, dark grounds                                |
| Paper           | `#F6F4EF` | Light grounds                                               |
| Lilac           | `#DCD8FF` | Tints and buttons on indigo. Ink on it is 13.9:1            |
| White           | `#FFFFFF` | The reversed logo, text on indigo                           |

Indigo is rare among UAE consumer brands (Careem is green, Talabat orange, noon yellow). Indigo on ink is only 2.7:1: never set one on the other for text or for the logo. Lilac on white is 1.4:1: use it as a fill, never as a line or text on white.

## Using the logo

- **Clear space:** two dot-widths on every side.
- **Minimum sizes:** horizontal lockup 24 px tall; stacked lockup 64 px; symbol 16 px (use `symbol-small` below 48 px).
- **Don't:** re-set the names in a font, use colours outside the table above, stretch, outline, add effects, separate the dots from the bowl, mirror the symbol on right-to-left pages, or put the colour logo on a busy photo (use `white`).

## On the website

`sites/alahillah/site.json` uses the `alahillah-indigo` theme preset (`packages/engine/src/theme.ts`): primary `#3D2BFF`, accent `#DCD8FF`, font pair `readex-pro` (one family for Latin and Arabic), radius `rounded`, buttons `bubble`. The preset was appended, not edited: the P1-18 `alahillah` preset keeps its values, because existing presets never change.

- **Bubble buttons:** the theme sets `--btn-radius: var(--btn-bubble, 9999px)`, and `@alahillah/ui/fonts/typography.css` defines `--btn-bubble` per `[dir]` as a four-value radius (border-radius corners are physical), so the square corner is bottom-right in English and bottom-left in Arabic. No button markup changed, so other sites render as before.
- **Header logo:** `png/logo-header.png`, uploaded through the studio photo picker as an Al Ahillah company photo and set as the `logo` of each page's Header. One logo serves both languages (the user's decision: English lockup, no Arabic text). The Header draws its logo 40 px tall, so the transparent canvas is 4.1:1: the lockup shows 164 × 28 px and the header stays on one row at 360 px.
- **Home hero:** the Hero's optional `background: "primary"` (indigo, white text, a white main button and an outlined second one, both with a visible focus ring) and its `mark`, `png/symbol-white.png` drawn whole at 10% opacity at the end edge: small in the top corner on phones, large from 640 px up, never mirrored, hidden from screen readers. The Checks panel warns when a theme's main colour plus a mark would drop text below 4.5:1 (ours keeps 6.0:1).

Checked on a local build of `sites/alahillah` with all of the above (2026-10-14; placeholder photos and a sample catalog, so photo weight differs from the demo):

- **Overflow:** every page (home, what we build, one service, work, how we work, about, contact) in EN and AR at 360 and 1280 px: **28/28** with status 200, the right `lang`/`dir`, `scrollWidth` = `clientWidth`, and a one-row header showing the logo. The hero's mark stays inside the section and clear of its text in all four views, and its two buttons share one row.
- **Lighthouse** (`LIGHTHOUSE_PAGES=/en/,/ar/`, mobile, median of 5): `/en/` 98 / 100 / 100 / 100 and `/ar/` 98 / 100 / 100 / 100 (performance, accessibility, best practices, SEO). One earlier run gave `/en/` 92 (TBT 253 ms); the re-run on the same build gave 98.
- **Arabic coverage:** Readex Pro has every letter of the site's Arabic, but lacks Persian/Urdu letters (پ چ گ ک ی, P1-03 fonts note): fine here, not for customer sites whose content may use them.

Follow-ups: a favicon drawn from the symbol (today the renderer writes a plain square in the primary colour), and a visible focus ring for the existing buttons on primary-tone bands such as the CTA band (primary on primary today; changing it alters other sites' markup, so it needs its own patch).
