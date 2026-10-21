# Architecture Decision Records

ADRs record **why** we decided something. Never rewrite an accepted ADR. To change a decision, write a new ADR (`/adr`) and mark the old one `Superseded by ADR-00NN`.

| ADR                                                           | Decision                                                                 | Status                            |
| ------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------- |
| [0001](0001-copy-data-not-code.md)                            | Copy data, not code (Canva-style templates)                              | Accepted                          |
| [0002](0002-platform-github-supabase-cloudflare.md)           | Platform: GitHub + Supabase + Cloudflare                                 | Accepted (confirmed by Phase 0)   |
| [0003](0003-static-release-per-version.md)                    | Immutable static release per published version                           | Accepted (confirmed by P0-03)     |
| [0004](0004-puck-visual-editor.md)                            | Puck as the visual editor                                                | Accepted (confirmed by P0-01)     |
| [0005](0005-local-studio-designs-in-git.md)                   | Local studio; designs in git                                             | Accepted                          |
| [0006](0006-owners-edit-data-not-design.md)                   | Owners edit data, not design                                             | Accepted (confirmed by P0-05)     |
| [0007](0007-bilingual-content-model.md)                       | Bilingual content model                                                  | Accepted (mechanics: 0010)        |
| [0008](0008-toolchain-and-dependency-policy.md)               | Toolchain and dependency policy                                          | Accepted                          |
| [0009](0009-section-versioning-policy.md)                     | Section versioning policy                                                | Accepted                          |
| [0010](0010-bilingual-editing-in-puck.md)                     | Bilingual editing in Puck: projection (one language at a time)           | Accepted                          |
| [0011](0011-github-free-until-launch.md)                      | GitHub Free until launch; protection at launch                           | Accepted                          |
| [0012](0012-cloudflare-prod-and-dev-accounts.md)              | Two Cloudflare accounts (prod, dev)                                      | Accepted                          |
| [0013](0013-catalog-update-dispatch-github-app.md)            | catalog-update started by the api Worker as a GitHub App                 | Accepted (confirmed by P0-05)     |
| [0014](0014-request-statuses-from-module-registry.md)         | Request statuses from the module registry; separate test numbers         | Accepted                          |
| [0015](0015-arabic-written-by-people-translate-deferred.md)   | Arabic written by people in Phase 1; machine translation deferred        | Accepted (exceptions: 0018, 0019) |
| [0016](0016-release-workflows-before-the-launch-gate.md)      | Release workflows before the launch gate (dev target, jobs, locks)       | Accepted                          |
| [0017](0017-email-templates-as-typescript-functions.md)       | Email templates as plain TypeScript functions, sent from the outbox      | Accepted                          |
| [0018](0018-ai-reviewed-arabic-for-templates-and-demos.md)    | AI-reviewed Arabic for templates and demos; fluent person before go-live | Accepted                          |
| [0019](0019-ai-reviewed-arabic-for-the-company-site.md)       | AI-reviewed Arabic for Al Ahillah's own site, including go-live          | Accepted                          |
| [0020](0020-alahillah-com-served-from-dev-before-the-gate.md) | alahillah.com served from the development account until the launch gate  | Accepted (temporary)              |
