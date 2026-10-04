# @alahillah/modules

Module registry (plan §17) and website type presets (plan §4), P1-02.

- `MODULES`: display (always on), services, quotes, booking, catalog, enquiries, orders. Each lists what it requires, its sections, forms, request statuses and transitions, portal tabs, the phase it is offered from, and its English and Arabic name.
- `defineModule()`: checks a definition's transitions only use its own statuses and that it doesn't require itself.
- `WEBSITE_TYPES` and `modulesForWebsiteType(type)`: preset module lists with English and Arabic names.
- `validateModules(enabled)`: unknown modules, Business Display turned off, and missing dependencies (for example booking requires services). `describeModuleIssue` makes each one a readable sentence.

Sections and form schemas are referred to by name here; they are implemented in `@alahillah/sections` (P1-06) and the api Worker (P1-05).
