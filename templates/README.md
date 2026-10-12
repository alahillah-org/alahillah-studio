# Templates

One folder per template (`templates/<name>/`): `site.json`, `pages/*.json`, `catalog-seed.json`.

- "Use template" (studio `/new`) copies a template into `sites/<slug>/` and its `catalog-seed.json` into the new company's services and categories. After that, nothing links the site to the template.
- "Save as template" creates a template from a **published** site, with business details replaced by placeholders.
- Editing a template never changes existing sites. Git history is the template's version history.
- Every template passes `pnpm designs:validate` and `packages/sections/src/templates.test.ts`. The test runs the real section registry and the Checks panel with both languages ready, and expects no findings.

## Catalog

| Template              | Website type     | Theme (preset · fonts · corners)                       | Pages                                          | Sample catalog                                | Best for                                                                                                                        | Preview                                                                                                |
| --------------------- | ---------------- | ------------------------------------------------------ | ---------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [Base](base/)         | Business Display | `warm-sand` · IBM Plex Sans Arabic · rounded           | Home, About, Services (text), Contact          | 6 services in 2 categories                    | Any small business that needs a bilingual presence: profile, gallery, reviews, FAQ, hours and a contact form. No catalog pages. | [demo-base](https://demo-base.a-hillah.com/en/) · [AR](https://demo-base.a-hillah.com/ar/)             |
| [Services](services/) | Services         | `forest` · Cairo · sharp                               | Home, Services, Service detail, About, Contact | 8 services in 4 categories (home maintenance) | Trades and service businesses that quote per job: handyman, maintenance, AC, movers.                                            | [demo-services](https://demo-services.a-hillah.com/en/) · [AR](https://demo-services.a-hillah.com/ar/) |
| [Cleaning](cleaning/) | Services         | `fresh-blue` · Alexandria + Noto Kufi Arabic · rounded | Home, Services, Service detail, About, Contact | 9 services in 3 categories                    | Home and office cleaning companies.                                                                                             | [demo-cleaning](https://demo-cleaning.a-hillah.com/en/) · [AR](https://demo-cleaning.a-hillah.com/ar/) |

**Preview links.** Demos run on the dev account's preview domain and expire after 14 days (plan §19.3). A new push of the demo site's branch refreshes them.

### Screenshots (home page, EN 1280 px and AR 360 px)

| Template | English                                                                  | Arabic                                                                 |
| -------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Base     | ![Base, English](../docs/research/assets/p1-15/base-en-1280.png)         | ![Base, Arabic](../docs/research/assets/p1-15/base-ar-360.png)         |
| Services | ![Services, English](../docs/research/assets/p1-15/services-en-1280.png) | ![Services, Arabic](../docs/research/assets/p1-15/services-ar-360.png) |
| Cleaning | ![Cleaning, English](../docs/research/assets/p1-15/cleaning-en-1280.png) | ![Cleaning, Arabic](../docs/research/assets/p1-15/cleaning-ar-360.png) |

## Content rules

- **Placeholder business.**
  - The profile name is "Your business" / «نشاطك التجاري». "Use template" replaces it with the customer's name, phone, WhatsApp and email.
  - Hours, address and map come from the customer, not the template.
- **No unverifiable claims.**
  - Default copy never claims licences, insurance, ratings, review counts, years in business or guarantees.
  - The About text and the sample reviews say plainly that they are placeholders to replace.
- **Sample catalog.**
  - `catalog-seed.json` has `"sample": true`.
  - Names, descriptions and price labels are bilingual examples. They are not market prices.
  - The owner edits or deletes them in the portal.
- **Photos.**
  - Only `placeholder:<name>` images: the wordless SVGs in `packages/sections/placeholders/`, made for this repository, with no third-party licence.
  - Alt text says the photo is a sample to replace.
- **Arabic.**
  - Modern Standard Arabic, with one term per English term (glossary in the [P1-15 research note](../docs/research/2026-10-12-P1-15-templates.md) §2).
  - Review record: same note, §4.
