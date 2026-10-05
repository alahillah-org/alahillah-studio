/**
 * Types next-intl and use-intl for every app (next-intl re-exports use-intl's types):
 * - `Messages`: `t("key")` only accepts keys that exist in the English catalogs.
 * - `Locale`: providers take the pinned Intl tag, never a bare "ar", so ICU `{n, number}`, `#` in
 *   plurals and `{d, date}` always use Western digits (plan §22). Use the app locale ("en" | "ar")
 *   for URLs, `lang` and `dir`; `useLocale()` returns the tag (see `appLocaleOf`).
 *
 * Type-only: nothing here reaches a bundle, so Workers that use this package stay free of use-intl.
 */
import type { AppConfig } from "use-intl";
import type { IntlTag } from "./index.ts";
import type { AppMessages } from "./messages.ts";

declare module "use-intl" {
  interface AppConfig {
    Locale: IntlTag;
    Messages: AppMessages;
  }
}

/** The augmented config. Re-exported by src/index.ts so this file is part of every program. */
export type IntlConfig = AppConfig;
