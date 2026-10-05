# ADR-0015: Arabic is written by people in Phase 1; machine translation is deferred

- **Status:** Accepted
- **Date:** 2026-10-05
- **Deciders:** Muhammad Basith
- **Evidence:** [`docs/research/2026-10-05-P1-05-api-worker.md`](../research/2026-10-05-P1-05-api-worker.md) sections 4 (authorising a user from the Worker) and 5 (DeepL plans and terms), and its Decisions table

## Context

Plan §7, §15.4, §16 and §22 gave the studio and the portal a **Translate** button: DeepL drafts the Arabic of a text through a `/v1/translate` endpoint in the api Worker, which P1-05 was to build. Researching it in P1-05 (2026-10-05) found:

- **DeepL's plans changed.** API Free can no longer be bought. **Developer** is free but has 1,000,000 characters for life (no reset), DeepL "reserves the right to perpetually store any Content", personal data is forbidden (with an indemnity) and the plan may be discontinued at any time. **Growth** costs about €29.75/month (€285.60/year), deletes texts at once and is not used for training. Both require attribution of unmodified output shown to end users and limit use to the customer's "internal purposes", which makes owner-facing use in the portal arguable.
- **Owners paste personal data** (phone numbers, names) into descriptions, which the Developer plan forbids.
- **The endpoint adds public surface:** a signed-in user's token checked by the Worker (a `can_translate` database function called as the user), rate limits per user, and a third secret and a third processor to name in the PDPL notes.
- **Phase 1 sells to 3–5 customers** (plan §27, "sell first"). We can write their Arabic as part of the service, and the site already handles missing Arabic safely: the item or page is hidden, never shown in English (ADR-0007, CLAUDE.md rule 3).

## Options considered

1. **DeepL Growth now:** the best-known Arabic quality and no retention. About €286 a year, a new processor, an attribution label, and an open question about owner-facing use.
2. **DeepL Developer now, Growth at launch:** free while building, but texts may be kept forever, personal data is forbidden, and the 1M-character cap never resets.
3. **Another provider** (Cloudflare Workers AI, or a Claude model through the Anthropic API): not researched; would need its own note.
4. **No machine translation in Phase 1:** people write the Arabic. UI strings are already two JSON files per area; site texts are written by our team; catalog text by the owner or by us.

## Decision

Option 4.

- Phase 1 has **no translate endpoint and no Translate button**. The api Worker exposes only `GET /health` and the forms endpoints (`/v1/forms/{enquiry,quote}`).
- **Arabic is written by people:**
  - UI strings in `packages/i18n/messages/ar/*.json` (as today);
  - site texts in `sites/<slug>/` by our team, with whatever tool we like, and marked `reviewed` before Arabic publishes;
  - services and products by the owner in the portal, or by our team in the studio on request.
- The editors show what is missing instead: the "EN: …" reference line under Arabic inputs and the missing-Arabic badge (P1-08, P1-09).
- No DeepL (or other translation) account and no translation secret are created. Form submissions and personal data are never sent to a translation service.
- A translate helper comes back as its own prompt when owners ask for it. That prompt chooses the provider after research (DeepL Growth, Workers AI or a Claude model); the P1-05 note keeps the design work (authorising through `can_translate` as the user, DeepL's API and terms).

## Consequences

- **Easier:** a smaller api Worker (no user-token path, no translation rate limits or secret); no translation cost, attribution or data-processing terms in Phase 1.
- **Harder:** more Arabic writing by hand for our team. An owner who can't write Arabic depends on us, and their new item stays hidden on the Arabic site until someone fills it (by design).
- ADR-0006's consequence "(Translate button drafts it)" does not hold in Phase 1: owners stay responsible for their Arabic, with our help.
- Updated: plan §6, §7, §8, §11, §15.4, §16, §22, §23, §27, §29 and Appendix A; prompt P1-05 (translate and its acceptance criterion deferred), P1-08 (no `TranslateButton`), P1-09 (no Translate buttons). The secrets inventory and the environments runbook were updated in P1-05.
