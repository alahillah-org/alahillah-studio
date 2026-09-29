# P3-05 · Hosted studio evaluation

| Field           | Value             |
| --------------- | ----------------- |
| Phase           | 3                 |
| Depends on      | P1-16             |
| Suggested model | Opus              |
| Size            | S                 |
| Plan references | §12, §30          |
| ADRs            | ADR-0005          |
| Reviewers       | security-reviewer |

## Goal

Decide, with evidence, whether and how to move the studio online, either for non-developer staff or for customers editing their own designs. Produce an ADR and follow-up prompts if the answer is yes.

## Research first

- [ ] Current pain points with the local studio (interview both developers, and look at the merge conflicts and time spent).
- [ ] Options:
  - studio hosted behind Cloudflare Access (staff only) with designs still in git (commits via the GitHub API);
  - designs moved into Supabase with version history;
  - a limited customer self-service editor (Puck permissions, restricted section palette, Arabic editor UI via Puck's dictionary).
- [ ] The security impact of each option (the studio then holds write access for every site), plus costs and effort.

## Requirements

### Must

- An evaluation note with evidence, costs, risks and effort per option.
- An ADR with the decision (it may be "not yet").
- If yes: new prompts via `/write-prompt`.

## Acceptance criteria

1. The ADR is accepted by both developers. The follow-up prompts exist, or the reasons for waiting are recorded.
