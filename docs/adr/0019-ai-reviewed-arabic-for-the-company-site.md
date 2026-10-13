# ADR-0019: AI-reviewed Arabic for Al Ahillah's own site, including go-live

- **Status:** Accepted
- **Date:** 2026-10-13
- **Deciders:** Muhammad Basith
- **Evidence:** [`docs/research/2026-10-13-P1-18-company-site.md`](../research/2026-10-13-P1-18-company-site.md) sections 7 (decisions) and 9 (Arabic review record); [ADR-0015](0015-arabic-written-by-people-translate-deferred.md); [ADR-0018](0018-ai-reviewed-arabic-for-templates-and-demos.md)

## Context

- **What the rules say.**
  - ADR-0015 and plan §22: before a real site's Arabic publishes, a fluent person on our team reads the site texts. Only then is `ar.reviewed` set to `true`.
  - ADR-0018 allows AI review for templates and demos only.
  - P1-18 criterion 5 applies this to `sites/alahillah` because it is a real site.
- **What P1-18 needs.** Al Ahillah's own site, `sites/alahillah`, shows its Arabic on the demo only when `ar.reviewed` is `true`, and the user reviews the demo in both languages.
- **The reviewer.** Asked who the fluent Arabic reviewer is, the user answered that no reviewer is needed and AI review is fine. Offered "AI review for the demo, a fluent read before go-live", the user chose AI review only, for go-live too (2026-10-13).

## Options considered

1. **A fluent person before the demo shows Arabic.** This is criterion 5 as written. The Arabic demo waits for someone who is not arranged.
2. **AI review for the demo; a fluent read before alahillah.com goes live.** This is ADR-0018 applied to the company site. The Arabic demo is available now, and the human check still happens before the public site.
3. **AI review only, for the demo and for go-live.** No human check at any point. The company accepts the risk on its own site.

## Decision

Option 3, **for Al Ahillah's own site only** (`sites/alahillah`).

- **How the review is done.** A separate reviewer agent reviews the Arabic of `sites/alahillah` and of Al Ahillah's catalog rows, applying the checklist in the P1-15 research note §2 plus the term list in the P1-18 note §4. The review is recorded in the P1-18 research note: who, when, what changed. `ar.reviewed: true` on this site means "AI-reviewed".
- **Customer sites are unchanged.** ADR-0015 and ADR-0018 still apply: a fluent person reads a customer's Arabic before it goes live.
- **When it is revisited.** If a fluent person later reads the site, they sign the review table in the P1-18 note.

## Consequences

- **Easier.** The Arabic demo and the go-live don't wait for a reviewer.
- **Harder.**
  - Our own public site carries Arabic that no fluent person has read.
  - A mistake an AI reviewer shares with the drafting model can go live.
  - The company site is the proof of our Arabic quality, so an error there costs more than on a demo.
- **Must do.**
  - P1-16's launch checklist marks the company site as an exception to "a fluent person has read the Arabic site texts" (this ADR).
  - P1-18 criterion 5 is recorded as met by AI review (prompt README and the research note).
  - Plan §22 notes this exception.
