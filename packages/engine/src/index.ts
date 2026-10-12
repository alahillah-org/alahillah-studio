// @alahillah/engine: design file schemas, the snapshot builder, theme tokens and the upgrade
// pipeline's types (plan §13). This entry point is pure (no Node APIs), so browser and Worker code
// can import it. The loader and writer, which use the file system, are in "@alahillah/engine/node".
export { canonicalize, canonicalJson, type Json } from "./canonical-json.ts";
export {
  checkDesign,
  passesChecks,
  type Check,
  type CheckCode,
  type CheckInput,
  type CheckLevel,
} from "./checks.ts";
export {
  catalogSeedFromRows,
  customerPhotoIds,
  PLACEHOLDER_PHOTO,
  PLACEHOLDER_PRICE,
  PLACEHOLDER_PROFILE,
  siteFromTemplate,
  templateFromSite,
  withNewSectionIds,
  type CatalogRow,
  type NewId,
  type NewSiteInput,
  type NewTemplateInput,
} from "./clone.ts";
export {
  addPage,
  deletePage,
  isHomePage,
  movePage,
  renamePage,
  SEO_HINTS,
  SEO_LIMITS,
  setPageSeo,
  setPageSlug,
  type PageProblem,
  type PageResult,
  type SiteDesign,
} from "./pages.ts";
export { isSafeLinkUrl, MAX_LINK_URL } from "./links.ts";
export * from "./schemas.ts";
export {
  buildSnapshot,
  catalogSource,
  matchesCatalogSource,
  type CatalogSource,
  localizeSection,
  localizeSections,
  type LocalizedSection,
  checkLocalizedText,
  publishedLocales,
  resolveLocalized,
  serializeSnapshot,
  SNAPSHOT_VERSION,
  SnapshotError,
  type BuildSnapshotInput,
  type ResolvedText,
  type Snapshot,
  type SnapshotLocale,
  type SnapshotPage,
  type SnapshotPhoto,
  type SnapshotProfile,
  type SnapshotSection,
  type SnapshotService,
} from "./snapshot.ts";
export { parseSnapshot, snapshotLocales, snapshotSchema } from "./snapshot-schema.ts";
export {
  hostname,
  localizedText,
  PAGE_SLUG,
  pageSlug,
  phone,
  SLUG,
  slug,
  type LocalizedText,
} from "./text.ts";
export * from "./theme.ts";
export { contrastRatio, mix, onColor, ON_DARK, ON_LIGHT, relativeLuminance } from "./contrast.ts";
export {
  createSectionRegistry,
  FILE_UPGRADES,
  type FileUpgrade,
  type Props,
  type RawDesign,
  type SectionDefinition,
  type SectionRegistry,
  type UpgradeStep,
} from "./upgrades.ts";
