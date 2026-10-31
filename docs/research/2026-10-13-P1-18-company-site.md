# P1-18 research: the Al Ahillah company site

Date: 2026-10-13 · Prompt: [P1-18](../prompts/phase-1/P1-18-company-site.md) · Branch `basith/p1-18` (from `main` at `1074cb4`).

All web sources were accessed on 2026-10-13. Everything below is a summary of patterns in my own words. No text, layout or image was copied from any site.

## Limits

- **How sites were read.** WebFetch returns a text summary of a page, not the rendered page. Visual details (stock photos, pop-ups) were not always visible, and counts or missing features are "likely", not certain. Re-check a competitor page before citing it.
- **Pages that failed.**
  - `appinventiv.com/uae` returned 404, and Pixelmatters returned almost no text.
  - No Riyadh agency was surveyed: search returned only listicles.
  - NN/g's pages on device frames and on scannable writing returned 404, and so did the UAE Design System's language-switcher page.
  - sunnah.com returned 403. Hadith were checked on mirrors, and hadith numbers differ by edition.
  - AAOIFI standards are members-only, so AAOIFI points come from secondary summaries.
- **Arabic tech terms** (section 4) are unverified against a published glossary, except the PWA term. The fluent reviewer must confirm them.
- **Ethics.** Section 3 collects what sources say and where they differ. It is **not a ruling**. Wording and policy are the user's decisions, ideally with a qualified scholar.

## 1. How studios present themselves

| #   | Site                     | Hero (paraphrased)                                  | Structure                                                                              | How web and mobile work is shown                                                         | Calls to action                          | Crowded or salesy                                                                                                          |
| --- | ------------------------ | --------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 1   | Thoughtbot               | Dependable software when the stakes are high        | Mega-menu, featured case, 4 services by stage, logos, 3 cases, open-source resources   | Named client quotes, one case with a result, open source and a public playbook           | "Let's talk" three times                 | Banner over the menu, three promos in a row, an unsourced outcome count                                                    |
| 2   | Clearleft                | A design partner that also builds client capability | Hero, event, hiring, podcast, 3 cases, articles, a founder's note                      | Named cases and published writing; little mobile                                         | Email us, read a case                    | Six or more competing promos; low-pressure tone                                                                            |
| 3   | ustwo                    | Digital products people stay with                   | Hero reel, intro, work cards, logos, a testimonial, 4 approach areas, ownership story  | Well-known consumer apps; B Corp and employee ownership                                  | Contact in header and footer only        | Stacked proof blocks, a self-reported score                                                                                |
| 4   | Pixelmatters             | Web and mobile products made with care              | Only the headline loaded                                                               | Not assessable                                                                           | n/a                                      | Generic copy in the part seen                                                                                              |
| 5   | Fueled                   | Strategy and precise execution                      | About 20 logos, 5 cases, expertise, blog, partner grid                                 | Web: concrete relaunches. Mobile: mostly adjectives, one named client                    | Explore work, contact                    | Logo wall, partner grid, superlatives                                                                                      |
| 6   | Ramotion                 | Product and brand design for growth                 | Logos with one-line results, services matrix, an 11-slide testimonial carousel         | Famous logos and metrics, loosely tied to the studio's role                              | Let's talk, phone, newsletter            | Repeated blocks, a large SEO link footer, "best in class" language                                                         |
| 7   | Made by Many             | Stop talking, start making                          | Video hero, 3–4 cases, 6 capabilities, testimonials, logos, industries grid            | Named cases and quotes; one large unproven claim                                         | Get in touch twice                       | Duplicated testimonials, tag clutter                                                                                       |
| 8   | Planetary                | A digital agency for evolving businesses (vague)    | Short menu, one-line hero, about 17 work cards **labelled by type**                    | Each card says Website, Mobile app or Platform: web and mobile are visible at a glance   | View a case, contact                     | Buzzword hero, repetitive cards                                                                                            |
| 9   | 37signals                | No pitch: numbered company principles               | Product links, principle tiles                                                         | Long-lived products and writing                                                          | Tile links                               | Calm, text first, no urgency                                                                                               |
| 10  | Purrweb (US and UAE)     | Design, web and mobile for start-ups and firms      | Cookie banner, mega-menu, logos, 4 projects, video testimonials, team bios, FAQ, form  | Per-project user and review counts; named team                                           | Contact and "request a quote" many times | Quote pop-ups, repeated blocks, dozens of menu links                                                                       |
| 11  | Misbau (Dubai)           | A small studio of considered apps and web tools     | Three-item menu, product cards with **status, platform and year**, 4 principles, form  | Cards say live on the App Store, Google Play or the web; no store links on the home page | Form, email                              | Calm, no pop-ups or fake logos. English only, no WhatsApp                                                                  |
| 12  | DXB Apps (Dubai)         | Dubai iOS/Android/AI developer with big counts      | One very long page: logos, stats, 15+ industries, compliance lists, pricing, FAQ, form | Case studies with unsourced percentages; review-site links are the checkable part        | Consultation, call, quote, WhatsApp      | Unsourced "No. 1" claims, government logos without context, WhatsApp text that says "website" on an app page, English only |
| 13  | Apptunix UAE (Abu Dhabi) | Top Abu Dhabi app company, "Arabic-first"           | Mega-menu, logo wall, stats, regulator names, cost estimator, FAQ                      | Self-reported counts; claims RTL design, but no Arabic version was found                 | About 12 CTAs, WhatsApp                  | WhatsApp number differs from the listed phone, "reply in 5 minutes" urgency, keyword stuffing                              |
| 14  | Code Brew Labs           | AI-driven digital transformation                    | Stats, award logos, 5 sub-brands, 6 cases, 25 awards, FAQ, offices                     | Metrics without method; numbers contradict each other on the same page                   | Call ×5, WhatsApp ×4, lead form          | Exit-intent pop-up, scarcity line, conflicting numbers                                                                     |

**UAE/GCC observations**

- WhatsApp is the expected contact channel (three of the four UAE sites), but it is often done carelessly: a different number, or the wrong pre-filled text.
- None of the four UAE sites showed an Arabic version in the fetched text, although some advertise Arabic work. **A real bilingual site is a differentiator.**
- Only one shows its legal entity, and none show a trade licence number. Showing them plainly is cheap trust.
- Common mistakes: big unsourced numbers, logo and compliance walls without context, urgency copy, pop-ups, a dozen CTAs, copy-paste errors and SEO city pages.

**5 patterns to adopt**

1. **One plain hero sentence** that names what we build, with one primary action.
2. **Work labelled by type, platform and status** (web, mobile, booking; live, demo, in development). Link only to things a visitor can open, and say plainly when something is private.
3. **A few real entries**, each with the problem, what was built and one checkable fact. Quotes only from real customers who agreed, or none.
4. **Who we are**: the people, where we are based, and the legal entity and licence details when the user approves showing them.
5. **Contact built for the Gulf**: WhatsApp, call and email as visible tap-to-act links, a short form, a reply time we really keep, all mirrored in Arabic, plus a short FAQ on process, pricing, ownership and support.

**5 patterns to avoid**

1. Unsourced, inflated or contradictory numbers.
2. Logos, badges, awards or regulator names we can't back with a real engagement or certificate.
3. Pop-ups, chat widgets, exit-intent forms, scarcity or urgency copy, and repeated CTAs.
4. Padding: duplicated blocks, stock team photos, mega-menus, SEO city pages. Keep the home page to 6–8 sections.
5. Claiming Arabic without delivering it: an English body under an Arabic menu, or English shown on Arabic pages.

## 2. UX for a B2B services site

| Topic                    | Evidence                                                                                                                                                                                                                         | Rules for this site                                                                                                                                                                                                                      |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hero clarity             | NN/g homepage principles: the home page is an elevator pitch; say what the organisation does and what visitors can do; no jargon; concrete examples over category names                                                          | The H1 is one sentence: who we help, what we build, the outcome. At most one supporting line. Two buttons whose labels name the action                                                                                                   |
| Scannable pages          | NN/g: people scan; informative images, not decoration                                                                                                                                                                            | One idea per section; headings that state the point; intros of 2–3 lines; card text under about 25 words. The contact action appears at least twice (hero and closing band)                                                              |
| Honest trust signals     | NN/g trustworthy design: trust comes from design quality, upfront disclosure (contact details, how pricing works), current content and links to the wider web. On-site testimonials meet scepticism; stock photos read as filler | No stock photos of people. Testimonials only if real, with permission; otherwise no section. Show real contact details and say plainly how pricing works. Link out to things that exist (live demos)                                     |
| Contact friction         | NN/g form design (labels above fields, no placeholder labels); Baymard (field count matters; one "full name" field beats first + last). The Baymard evidence is about checkouts, so it applies by analogy                        | The existing ContactForm is short. Next to it, show call, email and WhatsApp as visible links with their real values                                                                                                                     |
| Mobile-first navigation  | NN/g: a hamburger menu is the least discoverable pattern; a visible bar suits about 4–5 items. WCAG 2.2 SC 2.5.8 minimum target 24 px                                                                                            | Five menu items or fewer. Keep a contact button visible outside the menu on phones. The language switch stays visible                                                                                                                    |
| Accessibility            | GOV.UK accordion guidance: don't hide what everyone needs; never nest; headings act as buttons                                                                                                                                   | FAQ holds secondary questions; the key facts (process, pricing approach, ownership) also appear outside it. Lighthouse accessibility stays at 100                                                                                        |
| Presenting software work | NN/g carousels: many people see only the first slide; avoid autoplay; five slides or fewer. No NN/g evidence either way on device frames                                                                                         | Real screenshots with a caption saying what each shows. **Grid, not carousel.** A plain screenshot is enough: no phone frame is needed (so no new section variant). Screenshots never show real customers' data: sample data, and say so |

## 3. Islamic business ethics in practice

Sources are listed in full at the end. Strength of evidence: **strong** for the International Islamic Fiqh Academy (IIFA) resolutions and the hadith on deception; **medium** for fatwas on web work (mostly Hanafi, so one school is over-represented); **weak** for religion in marketing, music, adult content and lenient views on photographs (no dedicated source found).

**What the sources say**

- **Ṣidq and ghish.**
  - Sahih Muslim 102: the hadith of the wet grain, "whoever cheats is not of us".
  - Sahih al-Bukhari 2079: when buyer and seller tell the truth and make things clear, their deal is blessed.
  - Tirmidhi 1209, on the truthful merchant, has disputed grading, so it is encouragement rather than a proof text.
  - For a software studio, "honest measure" means stating plainly what we deliver, when, at what price, what is excluded, and any known limitation.
- **Amānah.**
  - Qur'an 5:1 and 17:34 (fulfil contracts and covenants) are cited widely.
  - No dedicated source on client data in service contracts was found.
  - Practical rule: keep client data, access and business information confidential, use them only for the agreed work, and hand them back at the end.
- **Gharar.**
  - In hire of services (ijārah), the work and the fee must both be known; only minor, unavoidable uncertainty is tolerated (Jordan Dar al-Iftā').
  - In istiṣnāʿ (made to order; AAOIFI Standard 11, secondary summary), the specification and price are known and the delivery date is fixed. A clause excluding the maker's liability for defects is not allowed.
  - Whether custom software is ijārah or istiṣnāʿ was not found in any source.
  - My inference: agree scope and price in writing, and price every change as a separate written agreement before the work starts.
- **Riba.**
  - IIFA Resolutions 51 (2/6) and 64 (2/7): an instalment price may be higher than the cash price if it is fixed at the contract, but **nothing may be added for late payment**.
  - Opinions differ on late-payment charges. IIFA 109 (3/12) forbids any increase. AAOIFI (secondary sources) allows a pledge to donate to charity that never becomes the seller's income.
  - **Deposits (ʿurbūn)** are allowed by IIFA 72 (3/8) if time-limited and counted toward the price. The majority of classical schools rejected forfeitable deposits; the Hanbalis allowed them.
- **Work a Muslim business may decline.** Fatwas cite Qur'an 5:2 (do not cooperate in sin) for:
  - alcohol;
  - gambling;
  - interest-based lending tools;
  - deceptive businesses.
  - Adult content and music-focused businesses were named in the brief but not separately sourced.
  - Mixed businesses split scholars: direct versus indirect help.
- **Presentation.**
  - Hanafi/Deobandi fatwas advise against images of living beings and music loops in web design. Others are more lenient (no source retrieved).
  - Qur'an 62:9: leave trade at the Friday call to prayer.
  - No source was found on using religion as a sales slogan. The closest is the Perlis fatwa committee forbidding commercial use of Qur'anic verses. The caution here is an inference from ṣidq.

**Rules for this site** (the user chose "conduct only, no religious words", 2026-10-13):

- **Claims.**
  - Only what we have done and can deliver.
  - No testimonials, client logos, counts, awards or guarantees we can't back.
  - Demos are labelled as samples.
  - No "Shari'ah-compliant" or "certified" claim.
- **Terms stated.**
  - Scope, price and timeline are written and agreed before work starts.
  - Each change is priced and agreed in writing before it is done.
  - No interest, no late-payment charge, no hidden fees.
  - The customer owns their code, content, domain and data.
  - We keep their and their customers' information confidential.
  - The user chose not to state payment terms yet: the site says the terms are written in the quote.
- **Imagery and media.**
  - Real UI screenshots and the existing abstract placeholders only.
  - No photos of people.
  - No audio, video or autoplay.
- **Work we accept.** Not stated on the site (the user's choice). It is handled privately when a project is discussed.
- **Hours.** Drafted as stated response hours that leave Friday midday free. **Superseded by the user's decision (2026-10-13):** no opening hours, and "we reply within one day, every day of the week". A reply within a day is a promise about how fast we answer, not about working through Friday prayer, so it does not conflict with the prompt's Friday rule.

**Open questions for the user** (not needed for this prompt, since terms are not stated on the site):

1. Deposit refundability.
2. How late payment is handled.
3. Whether a scholar reviews the contract template.
4. Policy for mixed businesses.
5. UAE legal review of the contract terms (VAT, statutory rights).

## 4. Bilingual tech branding

**Language switch** (W3C):

- Each language is labelled in its own language: "العربية" and "English". No flags.
- It is always visible and leads to the same page in the other language.
- The existing Header already does this, with "العربية" set in the system font on English pages (plan §22).

**Numbers and mixed text** (CLAUDE.md rule 4; MDN `<bdi>`; W3C bidi basics):

- Western digits through `ar-AE-u-nu-latn`.
- Phone numbers left to right.
- Latin names keep their official spelling inside Arabic (iOS, Android, WhatsApp, PWA).
- A Latin name next to a number, slash or bracket can reorder. Arabic copy avoids such constructions, because section text props are plain text: no inline markup is possible. Write «لنظامي iOS وAndroid», never "iOS/Android" inside Arabic.

**Term list** (proposed; the fluent reviewer confirms):

| English                   | Arabic                   | Note                                                                    |
| ------------------------- | ------------------------ | ----------------------------------------------------------------------- |
| Mobile app                | تطبيق جوال               | One term throughout                                                     |
| Web app                   | تطبيق ويب                | Never «موقع»                                                            |
| Website                   | موقع إلكتروني            |                                                                         |
| Customer portal           | بوابة العملاء            |                                                                         |
| Booking system            | نظام حجوزات              |                                                                         |
| Ordering system           | نظام طلبات               |                                                                         |
| Integration               | ربط الأنظمة / الربط مع … |                                                                         |
| Installable web app (PWA) | تطبيق ويب قابل للتثبيت   | web.dev Arabic uses «تطبيق الويب التقدمي» (the only term with a source) |
| Cross-platform            | يعمل على iOS وAndroid    | A plain description reads more easily than «متعدد المنصات»              |
| Request a quote           | اطلب عرض سعر             | P1-15 glossary                                                          |
| Price on request          | السعر عند الطلب          | P1-15 glossary                                                          |

The other P1-15 glossary terms (`Home` «الرئيسية», `About` «من نحن», `Contact` «تواصل معنا», `Chat on WhatsApp` «تواصل عبر واتساب») carry over unchanged.

**Font pair.** Note that the prompt's `alahillah-noto-kufi` is a typo: the id in `FONT_PAIRS` is `alexandria-noto-kufi`.

| Pair                   | Arabic page font bytes      | Weights            | Notes                                                                                                                                                                    |
| ---------------------- | --------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `cairo`                | about 65 KB                 | 200–1000, variable | One family draws Arabic, digits and the Latin product names, so lines with mixed text keep one height. Arabic home measured **97** locally (Services template, P1-15 §5) |
| `alexandria-noto-kufi` | about 216 KB                | 100–900            | Inter Latin and UAE Design System 2.0 alignment. Arabic home measured 93 locally and 90 on the demo (Cleaning)                                                           |
| `ibm-plex`             | 126–257 KB (static weights) | 100–700            | Arabic home measured 91 locally (Base)                                                                                                                                   |
| `readex-pro`           | about 54 KB                 | 160–700            | Lacks most Persian/Urdu letters; heaviest weight 700                                                                                                                     |

**Recommendation: `cairo`.**

- The Arabic home page must reach performance **95** (criterion 3).
- Cairo is the only pair already measured above 95 in Arabic.
- It keeps mixed Arabic/Latin tech lines in one family.
- Its Latin is serviceable but less refined than Inter. The alternative, if the user wants Inter or UAE Design System alignment, is `alexandria-noto-kufi`, which puts criterion 3 at risk.

## 5. Studio fit (existing sections only)

"Use template" from **Services**: website type Services, so the catalog drives "What we build", and the quote form is on. Each planned block maps to an existing section and variant:

| Page and block               | Section · variant                                                                                                                          | Notes                                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Every page: header           | `Header` · `inline` with a "Request a quote" page button                                                                                   | No logo photo (the user chose a text wordmark for now): the header shows the company name                  |
| Home: hero                   | `Hero` · `centered`, no image                                                                                                              | Fastest LCP (text); buttons: Request a quote (page) and See our work (page)                                |
| Home: what we build          | `ServicesGrid` · `cards`, source featured, no prices                                                                                       | Catalog rows; "Price on request" for all (user, 2026-10-13)                                                |
| Home: why we're different    | `About` · `highlights` (4)                                                                                                                 | Agreed scope and price · you own it · honest advice · no interest, no hidden fees                          |
| Home: proof                  | `About` · `text-image` with a real portal screenshot, plus a `CTABand` · `tint` with P1-17 `link` buttons to the live demos                | Real numbers only: the measured Lighthouse scores and the two languages (see the claims register)          |
| Home: how we work            | `About` · `highlights` (4 steps)                                                                                                           | Highlights hold at most four: discovery and fixed quote · build with demo links · launch · care afterwards |
| Home: FAQ                    | `FAQ` · `accordion`                                                                                                                        |                                                                                                            |
| Home: closing call to action | `CTABand` · `primary` (Request a quote · WhatsApp)                                                                                         |                                                                                                            |
| What we build                | `Hero` · `centered`, `ServicesGrid` · `list` (source all), `CTABand`                                                                       | Each service's description says the problem it solves and what the customer gets                           |
| Service detail               | `ServiceDetail` · `standard` + `QuoteForm`                                                                                                 | Not in the menu, as in the Services template                                                               |
| Work                         | `Hero` · `centered`, `Gallery` · **`grid`** of real portal screenshots, `About` · `text-image` per demo with a `CTABand` of `link` buttons | No carousel (section 2). Captions say the screenshots use sample data                                      |
| How we work                  | `Hero`, `About` · `highlights` (4 steps), `About` · `text-image` (ownership and terms), `FAQ`, `CTABand`                                   |                                                                                                            |
| About                        | `Hero`, `About` · `text-image` (the company, UAE base), `About` · `highlights` (principles, user-approved), `CTABand`                      | No invented history                                                                                        |
| Contact                      | `Hero`, `QuoteForm`, `HoursContactMap` · `split`, `Footer`                                                                                 | Form answers 503 on the demo until `workers.md` §3.1 step 0 (out of scope)                                 |
| Every page: footer           | `Footer` · `columns`                                                                                                                       |                                                                                                            |

**Findings**

- **Nothing missing.** No phone frame is needed: section 2 favours plain screenshots, so no stop for a new variant.
- **Navigation.** Seven pages exist, six with a menu label (Home, What we build, Work, How we work, About, Contact). NN/g suggests about five visible items. The desktop header shows them inline. On phones they are in the menu, with the quote button and the language switch outside it.
- **Demo links expire.** Demo hosts answer 410 after 14 days (plan §19.3). A link from the company site to `demo-*.a-hillah.com` breaks unless the demos are re-pushed. This is fine for the P1-18 demo period but **must be solved before alahillah.com goes live** (see section 8).
- **No public portal link.** The owner portal is not reachable publicly yet: `portal.alahillah.com` doesn't resolve, and the dev workers.dev host answers 404. So the site shows real screenshots only, with no "open the portal" link.
- **Screenshots.** They must come from the real portal with the demo companies' sample data, never a real customer's. They are uploaded through the studio photo picker (P1-17) as Al Ahillah company photos (PNG/JPEG/WebP, re-encoded to WebP).

## 6. Brand palettes (no logo yet; one accent colour)

> **Superseded 2026-10-14:** the brand identity in [docs/brand](../brand/README.md) replaced palette A with Electric Indigo `#3D2BFF` / Lilac `#DCD8FF` and the `readex-pro` font pair.

Checked with the engine's `themeContrastProblems` (primary as text on white and on its tint; text on the accent, 4.5:1):

| Option        | Primary   | Accent    | Primary on white | Text on accent    | Feel                                                                               |
| ------------- | --------- | --------- | ---------------- | ----------------- | ---------------------------------------------------------------------------------- |
| A. Night gold | `#14294B` | `#C99A2E` | 14.5:1           | dark text, 7.3:1  | Night sky and crescent gold (الأهلّة means "the crescents"). Close to `fresh-blue` |
| B. Teal sand  | `#0E4A4F` | `#D9A441` | 10.0:1           | dark text, 8.4:1  | Calm, Gulf coast tones                                                             |
| C. Ink teal   | `#16212E` | `#0F7C80` | 16.3:1           | white text, 5.0:1 | Most "software": near-black ink with one teal accent                               |

- Any of these needs a new preset `alahillah` appended to `THEME_PRESETS`, plus the `theme.test.ts` update. The alternative is the existing `fresh-blue` preset with the `cairo` font pair: no engine change, but less of our own identity.
- `ink-green` (`#1C2430` / `#1F8A70`) was rejected: no text colour reaches 4.5:1 on the accent.

## 7. Decisions (user, 2026-10-13)

| Question                | Answer                                                                                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Brand                   | A logo needs building. For this prompt: a text wordmark; the logo is a follow-up. **Done 2026-10-14: [docs/brand](../brand/README.md)**                     |
| Services                | Mobile apps; web apps and customer portals; booking and ordering systems; bilingual business websites                                                       |
| Mobile technologies     | React Native / Expo, Flutter, native Swift / Kotlin                                                                                                         |
| Prices                  | "Price on request" everywhere                                                                                                                               |
| Payment terms           | Not stated yet; the site says the terms are written in the quote, with no interest and no hidden fees                                                       |
| Values                  | Conduct only, no religious words; no list of declined work                                                                                                  |
| Phone and WhatsApp      | +971 56 303 2557, confirmed as Al Ahillah's real number (user, 2026-10-13)                                                                                  |
| Palette and fonts       | A. Night gold (`#14294B` / `#C99A2E`) as a new `alahillah` preset; font pair `cairo`. **Superseded 2026-10-14 by [docs/brand](../brand/README.md)**         |
| Proof the site may show | Portal screenshots (sample data), the template demos with their screenshots, measured Lighthouse scores. Not the studio editor                              |
| Email                   | `hello@alahillah.com`. **Precondition:** the user creates it in Zoho Mail before approving the demo                                                         |
| Location and licence    | "United Arab Emirates" only; no trade licence number on the site                                                                                            |
| Hours                   | No opening hours. "Message us any time; we reply within one day, every day of the week" (two answers, 2026-10-13)                                           |
| Arabic review           | AI review only, also for go-live ([ADR-0019](../adr/0019-ai-reviewed-arabic-for-the-company-site.md))                                                       |
| Real projects           | None yet. The site says nothing about client projects (the "will appear once owners agree" sentence was removed)                                            |
| Ownership wording       | "Your content, domain and data belong to you. For apps and systems we build for you, so does the code." Websites run on our shared engine, which stays ours |
| Catalog                 | Four services in two categories (Apps and systems; Websites), all featured, "Price on request"                                                              |

## 8. Go-live notes for alahillah.com (do not publish in P1-18)

Facts read on 2026-10-13 (`dig`, read-only):

- `alahillah.com` A records go to Cloudflare (104.21.27.250, 172.67.143.208), and the zone is in the production account (ADR-0012).
- `www.alahillah.com` doesn't resolve.
- Mail is Zoho:
  - MX `mx.zoho.com` (10), `mx2.zoho.com` (20), `mx3.zoho.com` (50);
  - TXT `v=spf1 include:zohomail.com ~all`;
  - TXT `zoho-verification=…`;
  - `_dmarc` TXT `v=DMARC1; p=none; …`.

What the first production publish needs, in order:

1. **The launch gate.** `docs/runbooks/environments.md` §7 (GitHub), then `publishing.md` §8:
   - the production R2 bucket and KV;
   - the tokens in the `production` environment;
   - a rehearsed publish and rollback on a test domain.
2. **P1-12 live proofs.** `docs/research/2026-10-11-P1-12-router-worker.md` §9. The relevant ones for this path:
   - Custom Domain and pattern routes in one Worker;
   - HTTPS and HSTS settings;
   - the security-header check on a production test domain.
3. **A production company.** Al Ahillah's company and its services in the **production** Supabase project. Demos read the dev project (ADR-0016), so the dev rows are not used by a production build. Then `companyId` in `site.json` is switched to the production company's id.
4. **Domains in `site.json`.** `domains.production: ["alahillah.com", "www.alahillah.com"]`, `domains.canonical: "www.alahillah.com"` (path A redirects the apex to `www`; the user may prefer the apex as canonical: decide then).
5. **Turnstile.** A production widget group (`alahillah-forms-prod-01`) covering both hostnames, its secret as `TURNSTILE_SECRET_PROD_01` in the prod api Worker, its site key in `scripts/release/turnstile-site-keys.json`, and `domains.turnstileGroup` in `site.json`.
6. **DNS (path A; the zone is already ours).** Per `domain-onboarding.md` §3:
   - Attach `alahillah-router` as a Workers **Custom Domain** for `alahillah.com` and `www.alahillah.com`. Cloudflare creates those two records itself.
   - Before that, the existing apex `A` records that serve today's page must be removed. That is the moment today's page stops: plan it with the user.
   - KV pointers: `www.alahillah.com` → the site release; `alahillah.com` → a redirect to `www`.
7. **Records that must stay untouched:**
   - the three Zoho `MX` records;
   - the SPF `TXT`;
   - the `zoho-verification` `TXT`;
   - `_dmarc`;
   - any DKIM `TXT` (a selector such as `zmail._domainkey`; check in the dashboard);
   - `portal` and `api` once they exist.
8. **Content changes at go-live.**
   - The demo-link buttons point at `demo-*.a-hillah.com`, which expire after 14 days. Before going live, either keep the demos refreshed (scheduled re-push), or point the buttons at permanent hosts. `company-site.test.ts` pins these buttons to `https://demo-*.a-hillah.com/`, so update that assertion in the same change.
   - A "see the portal" link becomes possible once `portal.alahillah.com` is live.
9. **The Arabic.** It is AI-reviewed only, for the demo and for go-live (ADR-0019, section 9): `ar.reviewed: true` means AI-reviewed. No fluent sign-off is needed at the launch gate for this site. If a fluent person reads it later, they sign section 9.
10. **Record** "publish alahillah.com" as the first production publish in P1-16's launch checklist.

## 9. Arabic review (criterion 5, ADR-0019)

| Step   | Who                                                           | When       | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------ | ------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Draft  | Claude Opus 5.5 (implementing session)                        | 2026-10-13 | All Arabic in `sites/alahillah` and the four catalog services, from the term list in section 4 and the P1-15 glossary                                                                                                                                                                                                                                                                                                                                                                                                              |
| Review | Claude Opus 5.5 (separate reviewer agent, P1-15 §2 checklist) | 2026-10-13 | 143 unique strings. **5 required changes (11 edits)**: «من صنعنا» read as "who made us"; «عرضك» meant "your offer"; «يتحدّث» read as "speaks"; «سهولة الاستخدام» claimed usability where Lighthouse measures accessibility («إمكانية الوصول»); bare «النطاق» (domain) clashed with «نطاق العمل» (scope), now «اسم النطاق». 1 terminology fix («جداول البيانات»), 7 style suggestions applied. Mechanical checks: no Latin punctuation, Western digits only, Latin names never next to digits, slashes or brackets, SEO titles ≤ 60 |

`ar.reviewed: true` on this site means AI-reviewed, by the user's decision (ADR-0019). No fluent person has read it.

## 10. Claims register (criterion 4)

Every claim on the site, with its evidence. Anything without evidence was removed.

| Claim on the site                                                                                                                                                                 | Evidence                                                                                                                                            |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| We build mobile apps, web apps and customer portals, booking and ordering systems, and bilingual websites                                                                         | The user's list of services (2026-10-13). Built so far: the My Business portal (P1-14), the template demos (P1-15), this site                       |
| Mobile apps with React Native and Expo, Flutter, or Swift and Kotlin                                                                                                              | The user's choice of technologies (2026-10-13). An offer, not a claim of past apps: the site shows no app store badges                              |
| Scope, price and timeline agreed in writing first; changes priced and agreed in writing                                                                                           | Company policy approved by the user (prompt ethics section, plan approval 2026-10-13)                                                               |
| Your content, domain and data belong to you; the code too for apps and systems; websites run on our shared engine                                                                 | The user's wording decision (2026-10-13)                                                                                                            |
| No interest, even on late payments; no hidden fees; store and hosting costs listed in the quote                                                                                   | Company policy (prompt ethics section); Apple and Google charge their own developer fees                                                            |
| Honest advice even when it means less work; asking commits you to nothing                                                                                                         | Company policy (prompt main goal and ethics section)                                                                                                |
| We keep your and your customers' information confidential and hand it back at the end                                                                                             | Company policy (amānah, section 3)                                                                                                                  |
| My Business: installable web app, sign-in with an emailed code, requests with one-tap WhatsApp and call, owners edit services and photos, the website updates a few minutes later | P1-14 research notes (PWA, OTP sign-in) and the portal itself; the screenshot shows its "updates about 2 minutes after your last change" notice     |
| Screenshots are real, with sample data                                                                                                                                            | Taken on 2026-10-13: the portal on the local stack with seeded sample rows, the demos live at `demo-*.a-hillah.com` (`docs/research/assets/p1-18/`) |
| On 12 October 2026 every demo page measured scored 100 for accessibility; the English home pages scored 95–96 for performance                                                     | P1-15 research note §6, the live-demo Lighthouse table (96, 96, 95; accessibility 100)                                                              |
| Fast pages ready for search engines (websites service)                                                                                                                            | P1-15 §5 (SEO 100 on every page measured locally) and section 11 below                                                                              |
| A small team of developers, based in the UAE                                                                                                                                      | Two developers (CLAUDE.md); location from the user                                                                                                  |
| We reply within one day, every day of the week                                                                                                                                    | The user's commitment (2026-10-13)                                                                                                                  |
| Phone and WhatsApp +971 56 303 2557, email hello@alahillah.com                                                                                                                    | The user (2026-10-13). The mailbox must exist before the demo is approved                                                                           |

## 11. Local build evidence (criteria 1–3)

- `pnpm designs:validate`: `ok sites/alahillah`.
- `packages/sections/src/company-site.test.ts`: 4 tests pass. The Checks panel has zero findings with both languages ready.
- **Build:** a snapshot from `sites/alahillah` plus a catalog file mirroring the four dev services, then `next build` and `check-export.ts`: "Export check passed: 168 files".
- **Overflow:** every page (home, what we build, one service, work, how we work, about, contact) in EN and AR at 360 and 1280 px. **28/28 passed** on the local build, and **28/28 passed on the demo** `https://alahillah.a-hillah.com` (release `20261012T220215Z-8f5065a-38314177364-1-0`, 2026-10-13): status 200, the right `lang`/`dir`, `scrollWidth` = `clientWidth`.
- **Lighthouse 13.5.0**, mobile, median of 5 runs, brotli-served (`LIGHTHOUSE_PAGES`, `apps/site-renderer/scripts/lighthouse.ts`):

  | Page                  | EN performance       | AR performance       |
  | --------------------- | -------------------- | -------------------- |
  | Home                  | 87 → **96** (re-run) | 98, re-run **95**    |
  | What we build         | 97                   | 96                   |
  | Service (Mobile apps) | 98                   | 89 → **95** (re-run) |
  | Work                  | 97                   | 97                   |
  | How we work           | 97                   | 96                   |
  | About                 | 94                   | 97                   |
  | Contact               | 97                   | 96                   |
  - Accessibility, best practices and SEO are **100 on all 14 pages**. CLS is **0** on every page.
  - The first full run happened while another session was building on the same laptop. Single runs on one page ranged 70–99, and the two medians under 90 came from total blocking time (487 ms and 379 ms).
  - The two pages, plus the Arabic home page, were re-run with nothing else running: `/en/` 96, `/ar/` 95 (both home pages meet criterion 3's 95), the Arabic service page 95. Total blocking time was about 190 ms.
  - The margin is thin on the Arabic home page (95). Re-measure on the demo.

## Sign-off (criteria 6 and 7)

- **Demo approved** by Muhammad Basith on a phone, in English and Arabic, on 2026-10-13: release `20261012T220215Z-8f5065a-38314177364-1-0` at https://alahillah.a-hillah.com/en/ and /ar/.
- `hello@alahillah.com` was created in Zoho Mail (user, 2026-10-13).
- **Go-live notes** (section 8) were reviewed and accepted by the user (2026-10-13).
- Nothing was published to production, and no DNS record was changed.

## Reviews

- **rtl-i18n-reviewer (2026-10-13): "Ready".**
  - No missing Arabic or English. All SEO fields, alt texts and button labels are bilingual. The live `/ar/` pages render `lang="ar" dir="rtl"` with Arabic meta and JSON-LD.
  - Three nits, left as they are:
    - Latin names inside Arabic plain text are not isolated, but they render correctly with Arabic on both sides.
    - Arabic slugs are Latin, as on the other sites.
    - `hreflang`/canonical are to be confirmed once the production domain is set.
- **code-reviewer (2026-10-13).** No Blocker. Code and design JSON are clean: the preset is appended, existing presets are unchanged, there are no section changes, and no code mentions this site.
  - Fixed:
    - Major: go-live item 9 contradicted ADR-0019.
    - Minor: the ethics "hours" rule is now marked as superseded.
    - Nits: the go-live note now mentions the pinned demo-link test assertion, and the claims register explains the third demo.
  - Left: `enabledModules` is duplicated from `templates.test.ts`. That is acceptable in tests; extract it if a third copy appears.

## 12. Findings and follow-ups

- **A service's "Details" text is never published.** Releases carry only `short_desc` (`private.release_catalog`), so the per-service page shows the short description. The four short descriptions therefore say the problem and what the customer gets (up to 300 characters). Follow-up: publish `body` on the service page (a minor change to ServiceDetail).
- **The "columns" footer shows an empty "Opening hours" heading** when a site has no hours. This site uses the "simple" footer instead. Fixing the section is a patch that changes existing renders, so it is a separate prompt.
- **The portal's Services list breaks names letter by letter at phone width** (P1-14). It was flagged as its own task, and that screen is not shown on the site.
- **A link button's address is shared by both languages,** and the demo roots always redirect to `/en/`. So Arabic visitors open the English side of a demo. Follow-up: a per-language link address, or a router redirect by `Accept-Language`.
- **Tall phone screenshots crop badly in 4:3 tiles.** The site uses real screenshots composed in EN/AR pairs on a plain background (no device frames).
- **Six single screenshots uploaded first are unused company photos** in the dev project (superseded by the pairs).
- **The demo sites show Al Ahillah's real phone number** on fictional businesses (P1-15). Calls from a demo reach us, which is acceptable for sales demos.
- **No logo yet:** the header shows the name as text. Designing the logo is a follow-up. **Done 2026-10-14: [docs/brand](../brand/README.md).**
- **The Header "inline" variant hides its button on phones.** The quote action is still in the hero and the closing band on every page.

## Sources

**Studio sites:**

- https://thoughtbot.com
- https://www.clearleft.com
- https://www.ustwo.com
- https://pixelmatters.com
- https://fueled.com
- https://www.ramotion.com
- https://www.madebymany.com
- https://www.planetary.co
- https://37signals.com
- https://www.purrweb.com
- https://misbau.com
- https://www.dxbapps.com
- https://www.apptunix.ae/mobile-app-development-company-abu-dhabi/
- https://code-brew.com/

**UX:**

- https://www.nngroup.com/articles/homepage-design-principles/
- https://www.nngroup.com/articles/trustworthy-design/
- https://www.nngroup.com/articles/photos-as-web-content/
- https://www.nngroup.com/articles/designing-effective-carousels/
- https://www.nngroup.com/articles/mobile-navigation-patterns/
- https://www.nngroup.com/articles/form-design-white-space/
- https://baymard.com/blog/checkout-flow-average-form-fields
- https://design-system.service.gov.uk/components/accordion/
- https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html

**Bilingual:**

- https://www.w3.org/International/questions/qa-site-conneg
- https://www.w3.org/International/questions/qa-html-dir
- https://www.w3.org/International/articles/inline-bidi-markup/uba-basics
- https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/bdi
- https://web.dev/learn/pwa/welcome?hl=ar

**Ethics:**

- Hadith:
  - https://hadithunlocked.com/muslim:102
  - https://www.islamweb.net/en/printfatwa.php?id=375469
  - https://hadithunlocked.com/tirmidhi:1315
  - https://hadithunlocked.com/bukhari:2079
  - https://en.tohed.com/hadith/tirmidhi/1209
  - https://islamtics.com/hadith/tirmidhi/1209/
- Contracts and gharar:
  - https://islamqa.org/shafii/darul-iftaa-jordan/228967/ruling-on-providing-medical-care-to-company-staff-in-exchange-for-money/
  - https://islamicmarkets.com/publications/istisnaa-and-parallel-istisnaa-scope-of-the-standard
  - https://journals.iium.edu.my/iiibf-journal/index.php/ijaiwf/article/download/1124/458/3239
- Riba, instalments, late payment and deposits:
  - https://iifa-aifi.org/en/32442.html
  - https://iifa-aifi.org/en/32398.html
  - https://iifa-aifi.org/en/32587.html
  - https://iifa-aifi.org/en/32466.html
  - https://islamweb.net/en/fatwa/270868/imposing-fines-for-late-installment-payments-is-riba
  - https://cis.aaoifi.com/ar/standards/ss-3-procrastinating-debtor/
  - https://seekersguidance.org/answers/shafii-fiqh/what-is-the-ruling-of-penalty-fees-given-to-charity/
  - https://www.al-feqh.com/en/`urbun-sale
- Work to decline:
  - https://islamqa.org/hanafi/muftionline/97892/developing-software-for-haraam-purposes/
  - https://www.aliftaa.jo/en-fatwas/2037/rss.aspx
  - https://seekersguidance.org/answers/hanafi-fiqh/which-of-my-web-development-tasks-count-as-assisting-in-sin/
- Images in web design:
  - https://islamqa.org/hanafi/darulifta-deoband/27836/is-it-halal-to-use-photos-in-website-design-for-income/
- Friday prayer:
  - https://www.islamandihsan.com/what-is-the-ruling-on-working-on-friday-during-the-time-of-friday-prayer-and-on-the-gain-obtained-in-that-time
- Religion in marketing:
  - https://muftiperlis.gov.my/index.php/fatwa/49-muamalah/1389-ruling-on-the-sale-of-products-using-ruqyah-verses-verses-of-al-qur-an-for-commercial-purposes

**Repo:**

- `docs/research/2026-10-12-P1-15-templates.md`
- `docs/research/2026-10-12-P1-17-section-photos-and-links.md`
- `docs/research/2026-10-04-P1-03-fonts.md`
- `docs/runbooks/publishing.md`
- `docs/runbooks/domain-onboarding.md`
- `docs/research/2026-10-12-P1-14-cloudflare-hosting.md`
