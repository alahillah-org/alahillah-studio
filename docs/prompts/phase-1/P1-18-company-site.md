# P1-18 · alahillah.com: the Al Ahillah company site (built in our studio, published as a demo)

| Field           | Value                                            |
| --------------- | ------------------------------------------------ |
| Phase           | 1                                                |
| Depends on      | P1-15, P1-17                                     |
| Suggested model | Opus                                             |
| Size            | L                                                |
| Plan references | §4, §13, §14, §15, §19.3, §22, §24               |
| ADRs            | ADR-0001, ADR-0007, ADR-0012, ADR-0015, ADR-0018 |
| Reviewers       | code-reviewer, rtl-i18n-reviewer                 |

## Main goal (read this first; every decision serves it)

A business owner visits our site, often on a phone and often in Arabic, before they ever message us. In one calm minute they should understand three things:

1. **Al Ahillah can build the software their business needs.** That means mobile apps (iOS, Android, cross-platform and installable web apps), web applications and customer portals, booking and ordering systems, integrations, and bilingual business websites.
2. **We put their interest first.** Clear scope and price before we start, software and data they own, honest advice even when it means a smaller job.
3. **We are trustworthy Muslims in business.** Truthful, keeping promises, fair terms with no interest and no hidden fees.

The site **is** the proof: fast, clean, perfect in Arabic and English, and built with our own studio. A visitor should think "these people build serious software and will look after my business", not "a template seller" or "an agency chasing a fee".

## Context

- **Built like any customer site**, as `sites/alahillah/` plus Al Ahillah's company rows in the **dev** Supabase project (CLAUDE.md rule 1). It is created with "Use template" in the studio, then designed in the editor using the P1-17 photo picker and link buttons.
- **This prompt ends with an approved, polished demo.** Going live on alahillah.com is **not** possible yet, and is a separate step:
  - the production publish needs the launch gate (`docs/runbooks/publishing.md` sections 1 and 8, ADR-0011);
  - it also needs the P1-12 live domain proofs (`docs/research/2026-10-11-P1-12-router-worker.md` section 9).
- **Facts verified on 2026-10-12** (re-check before relying on them):
  - **Demos.** A branch push that changes `sites/**` builds a demo at `<slug>.a-hillah.com`. It expires after 14 days and is `noindex`. The slug `alahillah` is not reserved (`scripts/release/changed-sites.ts`).
  - **Demo forms are off.** They answer **503** until the precondition in `docs/runbooks/workers.md` section 3.1 step 0 is recorded. A real form submission can't be tested on the demo.
  - **Arabic only shows when reviewed.** A demo shows Arabic only when `site.json` has `ar.status: "ready"` and `reviewed: true`.
  - **Lighthouse floor.** The minimums in `apps/site-renderer/scripts/lighthouse.ts` are performance 90 and 95 for accessibility, best practices and SEO. `LIGHTHOUSE_PAGES` measures any local build. On demos:
    - SEO reads about 66 because of `noindex`;
    - best practices reads 92 because Cloudflare Web Analytics injects a beacon that the CSP blocks (a P1-15 follow-up).
    - So measure SEO and best practices on the **local production build**.
  - **Theme presets** are `fresh-blue`, `warm-sand` and `forest`. Adding a preset means appending to `THEME_PRESETS` and updating `packages/engine/src/theme.test.ts` (it locks the list). Existing presets must not change.
  - **Font pairs** are `alahillah-noto-kufi`, `ibm-plex`, `cairo` and `readex-pro` (`FONT_PAIRS`, append-only).
  - **alahillah.com today** serves a page titled "Al Ahillah · الأهلّة" through Cloudflare, and `www.alahillah.com` does not resolve. Mail is Zoho: MX `mx.zoho.com`, `mx2`, `mx3`, plus SPF and DMARC records. **Never touch these DNS records.**
  - **Pattern to copy.** P1-15 (`docs/research/2026-10-12-P1-15-templates.md`) shows the working method: a research note, the Arabic glossary and review checklist, a template validation test, overflow and Lighthouse checks, and demo evidence.

## Our ethics: we work as Muslims (non-negotiable)

Show it through conduct and wording, not decoration or sermons.

- **Truthfulness (ṣidq), no deception (ghish).**
  - Every claim is true and checkable.
  - No invented clients, logos, testimonials, ratings, numbers, awards, case studies, or app store badges for apps that aren't published.
  - No mock-ups presented as real work.
  - No self-praise beyond the facts.
- **Trust (amānah).** State plainly that the customer owns their code, content, domain and data, and how we protect their and their customers' privacy.
- **Clear terms (no gharar).**
  - Scope, price and timeline are agreed before work starts.
  - Explain how changes are handled.
  - "From" prices must be real.
  - No hidden fees.
- **Fair dealing.** No dark patterns, fake urgency, countdowns or manipulative pop-ups. Asking a question carries no commitment.
- **No riba.** No interest on instalments and no late-payment interest.
- **Halal presentation.**
  - No music or autoplay media.
  - Prefer UI screenshots and abstract or geometric illustration over photos of people.
  - Opening hours respect Friday prayer.
- **The user decides religious wording and boundaries.** This includes:
  - any values statement;
  - whether to say which kinds of work we don't accept, such as gambling, alcohol, interest-based lending or adult content.
  - Never decide these yourself, and never use religion as a marketing slogan.

## Research first (before any code)

Write the findings to `docs/research/YYYY-MM-DD-P1-18-company-site.md`, with sources and the date accessed. Patterns only: never copy text or design.

- [ ] **How strong studios present themselves.**
  - 8–12 sites:
    - well-regarded product and software studio sites, for clarity and restraint;
    - studios known for **mobile apps**;
    - UAE/GCC software agencies, for local expectations and common mistakes.
  - For each:
    - the hero message;
    - the page structure;
    - how they prove web and mobile capability **without** fake claims;
    - calls to action;
    - what feels crowded or salesy.
  - End with 5 patterns to adopt and 5 to avoid.
- [ ] **UX for a B2B services site.**
  - Credible sources: Nielsen Norman Group, Baymard, GOV.UK, the UAE Design System.
  - Cover:
    - hero clarity;
    - scannable pages;
    - honest trust signals;
    - contact friction;
    - mobile-first navigation;
    - accessibility;
    - how to present app work.
- [ ] **Islamic business ethics in practice.**
  - Reputable sources on ṣidq, amānah, gharar and riba in commerce.
  - Turn them into concrete rules for the site's claims, payment terms, imagery and the work we accept.
  - List the open questions for the user.
- [ ] **Bilingual tech branding.**
  - The language switch, mixed Latin/Arabic product names, numbers.
  - Choose the font pair from `FONT_PAIRS` with reasons.
- [ ] **Studio fit.**
  - Map each planned page block to existing sections and variants, including the P1-17 photo field and link action.
  - If something is still missing (for example a phone-frame look for screenshots), **stop and ask**. It becomes its own prompt; don't build it here.

## Decisions to ask the user before planning (use AskUserQuestion)

- **Brand:** a logo file, colours and any brand guide. Without them, propose 2–3 restrained options.
- **Real facts:**
  - the services we offer, and which mobile technologies we commit to;
  - real "from" prices or "price on request";
  - the location and whether to show the trade licence number;
  - phone, WhatsApp, email and opening hours.
- **Payment terms to state:** for example milestones or a deposit, with no interest.
- **Values wording,** and whether to state the work we don't accept.
- **Real projects or apps we may show,** with the customer's permission.
- **Who is the fluent Arabic reviewer.**

## Requirements

### Must

- **`sites/alahillah/`**, created with "Use template" against the dev project. Al Ahillah's own services (including mobile apps) are catalog rows.
- **Pages.** Finalize after research, keeping each page short:
  - **Home:**
    - a hero with who we help and the outcome, in one sentence;
    - what we build, web and mobile;
    - why we're different: customer first, honest terms;
    - proof: the live demos, the owner portal as an installable app, real numbers;
    - how we work;
    - FAQ;
    - one clear closing call to action.
  - **What we build:** each type of software with the problem it solves and what the customer gets.
  - **Work:**
    - the template demos, linked with P1-17 link buttons;
    - the owner portal, shown with real screenshots;
    - real projects only with permission.
  - **How we work:** discovery, then a fixed scope and price, demo links during the build, launch (including app store publishing where relevant), and care afterwards. Also state ownership and payment terms.
  - **About:** the company, the UAE base, and our principles in the user's approved wording. No invented history.
  - **Contact:** WhatsApp, call, email and the form, plus a reply time and opening hours we can keep.
- **Design:**
  - simple, modern and calm;
  - generous space, one accent colour, strong typography;
  - no carousels for key content, parallax, autoplay or pop-ups.
  - A brand preset `alahillah` is appended to `THEME_PRESETS` if the user's colours need one.
- **Content:**
  - every text in EN and AR, with the Arabic written for Arabic readers;
  - SEO title and description per page and language;
  - `businessType: "ProfessionalService"`;
  - real details only.
- **Demo:** push the branch, then iterate with the user on the demo at `alahillah.a-hillah.com`.
- **Go-live notes:** a short section in the research note listing exactly what publishing to `alahillah.com` and `www.alahillah.com` will need at the launch gate. This covers:
  - a production company;
  - domains and the Turnstile group;
  - which DNS records to add, and which mail records must stay untouched.
  - **Do not publish.**

### Must not

- No fake proof of any kind, and nothing that conflicts with the ethics section.
- No code forked or special-cased for this site. No physical CSS classes. No missing Arabic.
- No new sections or variants in this prompt; that's a stop-and-ask.
- No production publish, no DNS change, and no change to the existing alahillah.com page.
- No new dependency without the checks in CLAUDE.md rule 10.

## Deliverables

- `sites/alahillah/` (site.json and pages).
- Al Ahillah's dev catalog rows (created in the studio).
- Optionally the `alahillah` theme preset with its test update.
- A site validation test.
- The research note with evidence and go-live notes.

## Acceptance criteria

1. **The studio builds it.** `pnpm designs:validate` passes. A validation test like `packages/sections/src/templates.test.ts` loads `sites/alahillah` with the real registry and expects **zero** Checks findings with both languages ready.
2. **No overflow.** Every page in EN and AR at 360 and 1280 px returns 200 with the right `lang`/`dir` and no horizontal scroll, on the local build and on the demo. rtl-i18n-reviewer says "Ready".
3. **Performance.** On the local production build, every page meets the repo minimums: performance ≥ 90, and ≥ 95 for accessibility, best practices and SEO. The home page reaches **performance ≥ 95** in English and Arabic, with CLS 0.
4. **Every claim is backed.** Every claim on the site is listed in the research note with its evidence, or removed. The user confirms the ethics wording, payment terms and values.
5. **A fluent person signs off the Arabic.** Record the name and date. `ar.reviewed: true` is set only after that; ADR-0015 applies, because this is a real site.
6. **The user approves the demo.** They review it on a phone in both languages and approve it. Record the date and the release id.
7. **Go-live notes are complete** and reviewed by the user. Nothing was published to production, and no DNS was changed.

## Tests to write

- The site validation test (unit).
- Overflow and Lighthouse evidence: the commands and their output in the research note.

## Out of scope

- Publishing to alahillah.com: the launch gate (P1-16), done with the user.
- Live form submissions on the demo: blocked by `workers.md` 3.1 step 0.
- New sections or variants.
- A blog.
- Online payments (CLAUDE.md rule 8).
- Building an actual mobile app.

## Stop and ask if

- Research contradicts this prompt, the plan or an ADR.
- A section, variant, dependency or paid service seems necessary.
- Any claim can't be backed by evidence.
- A religious or ethical wording question comes up.
- The user's brand assets or facts are missing.

## Handoff

- Update `docs/prompts/README.md`: status ✅, research note, follow-ups.
- Record "publish alahillah.com" as the first production publish in P1-16's launch checklist.
