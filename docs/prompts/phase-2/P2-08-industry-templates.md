# P2-08 · Industry templates from real projects

| Field           | Value                            |
| --------------- | -------------------------------- |
| Phase           | 2                                |
| Depends on      | P2-01, P2-02                     |
| Suggested model | Sonnet                           |
| Size            | M                                |
| Plan references | §1, §14, §27                     |
| ADRs            | ADR-0001                         |
| Reviewers       | rtl-i18n-reviewer, code-reviewer |

## Goal

Turn the best delivered customer sites into 3–4 new industry templates (for example Clinic with booking, Restaurant menu, Retail catalog, Home services with booking), so similar future customers start 80–90% done.

## Research first

- [ ] Review which live sites performed best: customer feedback, enquiries received, and page speed. Choose the candidates with the team.
- [ ] Confirm each candidate customer's consent to reuse the _design_ (never their content) where contracts require it.

## Requirements

### Must

- Use the studio's "Save as template" on each chosen published site. Verify that no customer data remains:
  - no names, phone numbers, emails, addresses or logos;
  - no real prices;
  - no customer photos.
    Enforce this with an automated "template hygiene" check added to `pnpm designs:validate`.
- Write fresh placeholder copy (EN/AR, reviewed by a fluent Arabic speaker) and catalog seeds.
- Publish a demo of each template to the preview domain. Update `templates/README.md` with screenshots and "best for".

## Acceptance criteria

1. The hygiene check fails when a template contains an email, phone number, domain or company ID (unit tests), and passes for the new templates.
2. Each template creates a new site and publishes a demo successfully.
3. The rtl-i18n-reviewer says "Ready". The Arabic review is documented.
