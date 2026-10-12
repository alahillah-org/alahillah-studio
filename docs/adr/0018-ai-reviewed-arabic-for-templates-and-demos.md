# ADR-0018: AI-reviewed Arabic for templates and demos; a fluent person before a customer goes live

- **Status:** Accepted
- **Date:** 2026-10-12
- **Deciders:** Muhammad Basith
- **Evidence:** [`docs/research/2026-10-12-P1-15-templates.md`](../research/2026-10-12-P1-15-templates.md) sections 2 (glossary and review checklist) and 4 (review record)

## Context

- **What the rules say.** ADR-0015 says people write the Arabic in Phase 1, and plan §22 says our team marks site texts `reviewed` before Arabic publishes. P1-15 acceptance criterion 3 asks a fluent reviewer to sign off the templates' Arabic.
- **What P1-15 needed.** It writes the default copy of three templates (Base, Services, Cleaning). It needs demos in both languages for sales, and a demo shows Arabic only when `site.json` says `ar.reviewed: true`.
- **The reviewer.** No fluent reviewer was arranged for P1-15. Asked who would sign off the Arabic, the team chose Claude ("you, using latest technologies", 2026-10-12).

## Options considered

1. **Wait for a fluent person.** Criterion 3 as written. The templates are ready, but the Arabic demos wait for someone who is not yet arranged.
2. **AI draft and an independent AI review for templates and demos; a fluent person before a customer's Arabic goes live.** The demos can show Arabic now. Model output can still be wrong in ways an AI reviewer shares, and nobody fluent has read it.
3. **AI review everywhere, customer sites included.** The fastest option. It gives up the human check where it matters most: a real business's public text.

## Decision

Option 2.

- **Templates and demos.** The default copy of `templates/*` and the demo sites built from them (`sites/demo-*`) may be reviewed by AI: a separate reviewer agent applying the checklist in the P1-15 research note §2. The review is recorded in the research note (who, when, what changed). `reviewed: true` on a demo site means "AI-reviewed", not human sign-off.
- **Customer sites.** ADR-0015 is unchanged. Before a customer's Arabic goes live (`publish`), a fluent person on our team reads the site texts, and only then is `ar.reviewed` set to `true`. A site made with "Use template" starts with `ar.reviewed: false` (engine `siteFromTemplate`), so the AI review never carries over.
- **The gap is closed later.** When a fluent person reads the templates, they sign the research note's review table (name and date).

## Consequences

- **Easier.** P1-15 ships with Arabic demos for sales. The glossary and review checklist are reusable for every site.
- **Harder.** Until a fluent person reads them, the templates' Arabic is unverified by a human, and a customer's site texts start from that copy. The publish step must not be treated as Arabic sign-off by itself.
- **Must do.**
  - P1-16's launch checklist includes "a fluent person has read the Arabic site texts" for each customer site (prompt updated).
  - Plan §22 now notes this exception.
  - P1-15 criterion 3 is recorded as met by AI review only (prompt README and research note §4).
