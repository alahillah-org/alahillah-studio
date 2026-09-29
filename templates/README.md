# Templates

One folder per template (`templates/<name>/`): `site.json`, `pages/*.json`, `catalog-seed.json`.

- Created by "Save as template" from a **published** site, with business details replaced by placeholders.
- "Use template" copies a template into `sites/<slug>/`. After that, nothing links the site to the template.
- Editing a template never changes existing sites. Git history is the template's version history.

The Base template and first industry templates are created by prompt `P1-15`.
