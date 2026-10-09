/**
 * UI message catalogs: `messages/<locale>/<namespace>.json`, one file per namespace. English is
 * the reference shape; the parity test (catalogs.test.ts) proves Arabic has exactly the same keys.
 *
 * Apps import only the namespaces they need, straight from the JSON files
 * (`@alahillah/i18n/messages/ar/site.json`), so the portal bundle never carries studio strings.
 */
import type catalog from "../messages/en/catalog.json";
import type common from "../messages/en/common.json";
import type portal from "../messages/en/portal.json";
import type site from "../messages/en/site.json";
import type studio from "../messages/en/studio.json";

export const MESSAGE_NAMESPACES = ["catalog", "common", "portal", "site", "studio"] as const;
export type MessageNamespace = (typeof MESSAGE_NAMESPACES)[number];

/** Every namespace, keyed by its file name. Typed from the English files. */
export type AppMessages = {
  catalog: typeof catalog;
  common: typeof common;
  portal: typeof portal;
  site: typeof site;
  studio: typeof studio;
};
