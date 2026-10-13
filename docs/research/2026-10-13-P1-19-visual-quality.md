# P1-19 research: visual quality pass (review, decisions, photos to upload)

Date: 2026-10-13 · Prompt: [P1-19](../prompts/phase-1/P1-19-visual-quality-pass.md) · Companion notes: [icons and tokens](2026-10-13-P1-19-icons-and-tokens.md), [demo photos](2026-10-13-P1-19-demo-photos.md)

## 1. The review, re-run

Every page of the four live demo sites was crawled on 2026-10-13: `alahillah`, `demo-cleaning`, `demo-services` and `demo-base`. Each page was screenshotted in EN/AR at 1280 and 390 px with Playwright (local Chromium) and its title, images and overflow recorded.

- **Confirmed findings:**
  - **Placeholder photos.** All 7 images on the cleaning home page, the repair hero and every base image are `placeholders/*.svg`.
  - **The "Your business" title bug.** It is on every non-service page of both industry demos.
  - **No services photos.** Services pages and service-detail pages have no images at all.
  - **Grid gaps.** The company site has 4 services in a 3-column grid. The repair site has 3 steps in a 4-column grid.
- **New findings:**
  - **The title bug is wider.** On the Base template the placeholder name even leads the home title: "Your business · Friendly local service".
  - **No overflow.** No page overflows sideways.
- **Already supported, so not built:**
  - **Service-card photos.** `ServicesGrid` already shows a service's catalog photo when it has one. The demos just have none yet.
  - **A full-bleed photo hero with an overlay.** It already exists as Hero `background` (its contrast is unit-tested).

## 2. Decisions (the user, 2026-10-13)

| Question                 | Decision                                                                                                                                                                            |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| People in demo photos    | **No people at all.** Rooms, results, tools and equipment only, as on the company site (P1-18 §imagery).                                                                            |
| Trust on fictional demos | **Labelled samples.** Testimonials and figures are allowed on demos, and the section says so: "Sample reviews / Sample figures, shown to illustrate this design." (`sample: true`). |
| Who uploads the photos   | **The user picks and uploads** them to the demo companies in the dev project (studio photo picker and catalog editor). Claude wires the section photo ids into the designs.         |
| Live sites' HTML         | **Look identical is enough.** Class names may change while computed styles stay the same, proven by pinned-browser screenshots.                                                     |

## 3. What was built

- **Optional theme tokens** (`packages/engine/src/theme.ts`; ADR-0009: minor, no `tokenSchemaVersion` bump):
  - `buttonStyle` (`solid` / `pill` / `square`);
  - `density` (`compact` / `comfortable` / `airy`);
  - `shadow` (`none` / `soft` / `raised`).

  Each one emits its CSS variables only when set, so snapshots of sites without them keep their bytes. Sections use `var(--token, fallback)` classes whose fallbacks are the old values.
  - **Why fallbacks and not `:root` defaults:** a `:root { --btn-radius: var(--radius) }` breaks wherever the theme sits on an inner element. The studio section gallery does that.

- **Titles.** The renderer appends the business name to a page's SEO title once, unless the title already names it (`titleWithSiteName`, `apps/site-renderer/lib/seo.ts`). The company site and the test site keep their titles.
- **Placeholder check.** `checkDesign` reports `placeholder-content`:
  - template placeholder text is blocking once a site is past draft;
  - placeholder photos are a warning on a demo and blocking from `approved` on.
- **Floating contact button.** A site setting, `floatingContact` (`whatsapp` / `call` / `both`).
  - **Data path:** it is carried in the snapshot only when set, and the renderer draws it on every page. When it is on, the footer gets room for up to two stacked buttons; an e2e test checks the copyright line stays clear.
  - **Templates:** "Use template" copies the setting.
- **Sections** (every prop optional; absent means the old look):
  - **Shared appearance props:** `grid: "auto"`, `cardStyle`, and `background` (plain, tint or gradient from theme colours) on `ServicesGrid`, `About` (highlights) and `Testimonials`.
  - **Automatic grid rule:** 1–4 cards in one row. 5 cards make 3 + 2 centred, 6 make 3 + 3, 7 make 4 + 3 centred. There is never one card alone under full rows.
  - **Icons:** a curated set of 41 `lucide-react` icons, stored by name (`core/icon-names.ts`) and imported statically (`core/icons.tsx`). Only arrows, chevrons, send and truck mirror in Arabic.
  - **Numbered highlights** for steps, with Western digits in Arabic.
  - **New `TrustStrip` section** (`row` / `cards`) with 2–4 facts.
  - **`sample` flag** on Testimonials and TrustStrip.
- **Studio:** the three tokens and the floating button in site settings. The editor gets the new fields from the section configs.
- **Templates now differ beyond colour:**

  | Template | Buttons | Spacing     | Shadow | Hero             | Distinctive sections                                                                                  | Floating        |
  | -------- | ------- | ----------- | ------ | ---------------- | ----------------------------------------------------------------------------------------------------- | --------------- |
  | Base     | solid   | airy        | none   | centred text     | outlined icon cards, sample testimonials                                                              | WhatsApp        |
  | Cleaning | pill    | comfortable | soft   | split photo      | tinted trust strip (sample figures), elevated service cards, gradient icon cards, sample testimonials | WhatsApp        |
  | Services | square  | compact     | raised | photo background | trust cards (sample figures), numbered steps, outlined service cards                                  | WhatsApp + call |

  The same edits were applied to the demo sites. The company site got the automatic grid, icons, numbered steps and the floating WhatsApp button.

### Evidence: the three templates side by side (acceptance criterion 4)

Home pages of the demo sites built from each template, rendered by the site renderer from a local snapshot (template sample catalog, placeholder photos), EN at 1280 px:

- [Base](assets/p1-19/base-home-en-1280.jpg)
- [Cleaning](assets/p1-19/cleaning-home-en-1280.jpg)
- [Services](assets/p1-19/services-home-en-1280.jpg)

### Review decisions (2026-10-13)

- **Placeholder check, narrowed** (code review):
  - The template name is matched only as the whole site name, or as a whole " · " segment of a page title or menu name.
  - The template photo caption is matched only as the whole alt text, and at the photo's level: a warning on a demo.
  - Ordinary copy such as "Your business deserves…" or «تنمية نشاطك التجاري» is never flagged (unit test).
  - A studio test runs the checks over every `sites/demo-*` and requires nothing blocking.
- **Sample content** (security review): a `sample: true` section is a warning on a demo and blocking from `approved`.
- **The gradient background** starts at the theme's contrast-checked tint (6%, `TINT_WEIGHT`) and ends at white. A unit test covers it, because axe can't measure text over a gradient.
- **Gallery:** six showcase items cover the new appearance props and two non-default token sets, so P1-16's baselines include them.
- **TrustStrip values are free text,** not formatted numbers. A fact is often not a number ("Same day", «في اليوم نفسه»), and the authors type Western digits (`ar-AE-u-nu-latn`). The value is isolated with `<bdi dir="auto">`, so "1,200+" keeps its sign in Arabic.
- **The renderer's sample fixture now has `floatingContact: "both"`,** so its home and service screenshot baselines change. They come from the CI baseline run. The "look unchanged" proof was taken before this change (§4).
- **Footer room** is reserved only when a floating button will actually show, meaning the profile has that contact.

## 4. Proof that existing sites look the same

- **Snapshots.** Engine snapshot tests show snapshots without the new settings are unchanged. `sites/p0-05-test` (approved) is the one design whose files did not change.
- **Pixels.** The site renderer's pinned-browser e2e compares full-page screenshots of the sample site's home and service pages in EN/AR at 360/1280. It passed (92/92) twice after the class changes: after the tokens, and after all section changes. These pages use every section variant the test site uses.
- **Hash test.** `designs-stable.hashes.json` was then re-recorded, as its header describes for a deliberate change.

## 5. Photos to upload (the user)

Rules:

- No people (decision above).
- Pexels or free Unsplash only. Never "Unsplash+" (see the photo note).
- Landscape, at least 2400 px wide where possible.

Then:

1. Record each photo in the manifest below: title, photographer, page URL, licence, date, and "no people, no logos" checked.
2. Upload each photo as a company photo of the demo company in the **dev** project:
   - section images through the studio photo picker;
   - service photos through the catalog editor (they attach to the service directly).
3. Send me the section photo ids.

| Site                | Where                          | What                                                                                                                                                              | Candidates from the photo note (no-people rows)                                                                                                                                   |
| ------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| demo-cleaning       | Hero (split)                   | A bright, clean modern living room                                                                                                                                | `living-room-with-marble-fireplace-WgkA3CSFrjc`, `living-room-furniture-near-kitchen-hZE6VQVbMco` (U)                                                                             |
| demo-cleaning       | 6 services (catalog)           | Regular: tidy living room · Deep: spotless kitchen · Move-in/out: boxes in an empty room · Sofa: clean sofa · Office: empty bright office · Windows: clean window | Move-in `packed-boxes-…-4246098` (P) · Office `tables-and-chairs-in-a-library-6550121` (P) · others: search "clean modern kitchen", "white sofa living room", "clean window view" |
| demo-cleaning       | Gallery (3) and About          | Clean "after" interiors                                                                                                                                           | Same series as the hero                                                                                                                                                           |
| demo-services       | Hero (background)              | Tools or a finished repair, darkish so text stays readable                                                                                                        | `tools-and-paper-instruction-for-furniture-assembly-5805491` (P), `paint-roller-in-white-paint-tray-eQ-8iUrb07g` (U)                                                              |
| demo-services       | 6 services (catalog)           | Tools, sockets, taps, paint, AC unit: objects only                                                                                                                | Sockets `sockets-on-white-wall-at-home-5691599` (P) · Taps `faucet-connected-with-blue-pipe-4494662` (P), `gold-colored-faucet-…` (U) · AC: search "air conditioner unit wall"    |
| demo-base           | Gallery (6) and About          | Neutral shop or office interiors                                                                                                                                  | Search "small shop interior", "cafe interior empty"                                                                                                                               |
| alahillah (company) | Home "Try our sample websites" | Screenshots of the two demos (after photos are in)                                                                                                                | Take them with the studio's screenshot workflow; real screenshots, sample data                                                                                                    |

**Prepared (2026-10-13):** 29 free Unsplash photos were downloaded with the user's approval and checked at full size. 25 passed; their manifests are [cleaning](assets/p1-19/cleaning-photos.json), [services](assets/p1-19/services-photos.json) and [base](assets/p1-19/base-photos.json).

- **Rejected after download (4, all cleaning):**
  - gallery-4: a wall of framed family portraits;
  - gallery-5: two people visible through a glass wall;
  - svc-office: brand logos on the monitors;
  - svc-windows: a blurred shape behind the glass that may be a person.

- **Replacements:** 4 more were approved and downloaded. Three passed (cleaning gallery-4 bathroom, gallery-5 bedroom, svc-office). The window replacement was rejected too: readable shop signs and possibly people on the street seen through the panes. **Window cleaning still has no photo.**
- **Uploaded (2026-10-13):** all 28 kept photos were uploaded to the demo companies in the dev project, with English and Arabic descriptions. Section photos were saved into `sites/demo-*/pages/*.json` through the studio editor. Service photos were attached in the catalog: 5 cleaning services and 6 services ones.
- **Still a placeholder:** the Base home hero. Its centred layout never shows the photo; it only leaves a "placeholder" warning in Checks.

- **Edited:** the sink photo had a small engraved brand mark, retouched out (recorded in the manifest).
- **Kept with a note:** faint embossing on the AC bracket and an out-of-focus street sign through a café window. Neither can be read.

Manifest, one per site (`docs/research/assets/p1-19/<site>-photos.json`):

```json
{
  "title": "",
  "photographer": "",
  "page": "",
  "licence": "Pexels",
  "downloaded": "2026-10-",
  "originalSize": "",
  "noPeopleNoLogos": true,
  "changes": "cropped 3:2, re-encoded"
}
```

## 6. Open items in this prompt

**Status (2026-10-13):** part 1 is in PR #49. The code review's 3 Major, 5 Minor and 3 Nit findings are all resolved there (§3 "Review decisions"); the one remaining open item is the demo e2e below. `pnpm verify` passes. The prompt stays 🟨 until part 2.

Still open:

- A photo for the Window cleaning service (§5).
- The company site: a larger My Business image, and preview cards with screenshots for the sample sites.
- Renderer e2e on the real demo pages (EN/AR × 360/1280) and the Lighthouse budget with photos (acceptance criterion 5).

## 7. Follow-ups

- **Section photos.** Wire the section photo ids into the demo designs when the user sends them, then rebuild the demos.
- **Editor canvas.** It doesn't draw the floating button or reserve the footer room for it; the published site does.
- **Trust strip on phones.** It stacks one fact per row; a two-column phone layout would shorten the page.
- **Lighthouse budget** for the photo demos: check it in CI after the photos are uploaded (the P1-10 budget).
- **Phase 2:**
  - motion preset;
  - before/after section;
  - industry templates with their own layouts (P2-08).
