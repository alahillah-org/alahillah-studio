# Documentation

| Folder                          | What's inside                                                      | Authority                             |
| ------------------------------- | ------------------------------------------------------------------ | ------------------------------------- |
| [plan/](plan/technical-plan.md) | The technical plan (v2.1): architecture, data, publishing, roadmap | **Source of truth** for what we build |
| [adr/](adr/README.md)           | Architecture Decision Records: why each key decision was made      | **Source of truth** for decisions     |
| [research/](research/README.md) | Sourced research notes behind decisions and features               | Evidence                              |
| [prompts/](prompts/README.md)   | Feature prompts, one per unit of work, with status                 | Work queue                            |
| [ai/](ai/ai-workflow.md)        | How we build with Claude: workflow, models, guardrails, MCP        | Process                               |
| [runbooks/](runbooks/)          | Accounts, environments, secrets inventory, rotation, offboarding   | Operations                            |

`plan/technical-plan-v1.md` is the superseded original plan (multi-tenant SaaS portal), kept for history only.

Order of authority when documents disagree: **ADR > plan > prompt > research note**. Fix the lower document, or write a new ADR.
