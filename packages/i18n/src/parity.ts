/**
 * English/Arabic parity of the UI message catalogs (CLAUDE.md rule 3). Used by the catalog tests
 * only; not exported from the package entry, so no app bundles it.
 *
 * Both sides are `{ <namespace>: <catalog> }` objects. A problem is reported when:
 * - a key exists in only one language, or a value is not a string;
 * - a message is empty;
 * - the two messages use different ICU arguments or rich-text tags;
 * - a message does not format (ICU syntax error, or an argument the English message doesn't have);
 * - an Arabic message has no Arabic letter, or an English one has Arabic letters (a pasted or
 *   untranslated string), unless the key is allowed to (language names in their own script);
 * - an Arabic `plural` lacks one of Arabic's six categories (3 needs "few", 11 needs "many").
 */
import { createTranslator, type IntlError } from "use-intl/core";
import { intlLocale, type Locale } from "./index.ts";

export type ParityOptions = {
  /** Keys whose Arabic message may contain no Arabic letter, e.g. `common.language.en`. */
  latinInArabic?: readonly string[];
  /** Keys whose English message may contain Arabic letters, e.g. `common.language.ar`. */
  arabicInEnglish?: readonly string[];
};

const ARABIC_LETTER = /(?=\p{Script=Arabic})\p{L}/u;
const TAG = /<([A-Za-z][\w-]*)>/g;
const BRANCHING = new Set(["plural", "select", "selectordinal"]);
const ARABIC_PLURAL_CATEGORIES = ["zero", "one", "two", "few", "many", "other"] as const;

/** Flattens nested objects to dotted keys; leaves keep their raw value. */
export function flatten(value: unknown, prefix = ""): Map<string, unknown> {
  const out = new Map<string, unknown>();
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) {
      for (const [path, leaf] of flatten(child, prefix ? `${prefix}.${key}` : key)) {
        out.set(path, leaf);
      }
    }
  } else {
    out.set(prefix, value);
  }
  return out;
}

/**
 * The ICU argument names of a message: `{name}`, `{n, number, …}`, and the arguments inside
 * plural/select branches. Branch bodies are message text, so `one {day}` is not an argument.
 * A small scanner, not a full parser: formatting in both languages catches syntax errors.
 */
function argumentNames(message: string): Set<string> {
  const names = new Set<string>();
  let i = 0;
  const skipSpace = () => {
    while (i < message.length && /\s/.test(message[i] ?? "")) i++;
  };
  // Message text, up to the `}` that closes a branch (or the end).
  const text = (inBranch: boolean): void => {
    while (i < message.length) {
      const char = message[i];
      if (char === "'") {
        // '' is a literal apostrophe; '{…}' quotes syntax characters up to the next apostrophe.
        const next = message[i + 1];
        if (next === "'") i += 2;
        else if (next === "{" || next === "}" || next === "#" || next === "|") {
          const end = message.indexOf("'", i + 1);
          i = end === -1 ? message.length : end + 1;
        } else i++;
      } else if (char === "{") {
        i++;
        argument();
      } else if (char === "}" && inBranch) {
        i++;
        return;
      } else i++;
    }
  };
  const argument = (): void => {
    skipSpace();
    const name = /^[^\s,{}]+/.exec(message.slice(i))?.[0] ?? "";
    i += name.length;
    if (name) names.add(name);
    skipSpace();
    if (message[i] !== ",") {
      i++; // the closing brace
      return;
    }
    i++;
    skipSpace();
    const type = /^\w+/.exec(message.slice(i))?.[0] ?? "";
    i += type.length;
    skipSpace();
    if (BRANCHING.has(type)) {
      if (message[i] === ",") i++;
      // Branches: `selector {text}` pairs (and an optional `offset:n`) up to the closing brace.
      while (i < message.length) {
        skipSpace();
        if (message[i] === "}") {
          i++;
          return;
        }
        const selector = /^[^\s{}]+/.exec(message.slice(i))?.[0] ?? "";
        i += selector.length;
        skipSpace();
        if (selector.startsWith("offset:")) continue;
        if (message[i] !== "{") return; // malformed: formatting reports it
        i++;
        text(true);
      }
      return;
    }
    // number/date/time with an optional style or skeleton: skip to the closing brace.
    let depth = 1;
    while (i < message.length && depth > 0) {
      if (message[i] === "{") depth++;
      else if (message[i] === "}") depth--;
      i++;
    }
  };
  text(false);
  return names;
}

/** Sorted, de-duplicated ICU argument names and rich-text tag names of a message. */
export function placeholders(message: string): { args: string[]; tags: string[] } {
  const tags = new Set([...message.matchAll(TAG)].map((match) => match[1] ?? ""));
  return { args: [...argumentNames(message)].sort(), tags: [...tags].sort() };
}

type SampleValues = Record<string, number | ((chunks: string) => string)>;

/** Formats `key` the way an app would, with sample values for the English placeholders. */
function formatProblem(
  catalogs: Record<string, unknown>,
  locale: Locale,
  key: string,
  english: string,
): string | null {
  const errors: IntlError[] = [];
  const t = createTranslator({
    locale: intlLocale(locale),
    // The catalogs are checked shape-by-shape above; here they are only formatted.
    messages: catalogs as never,
    timeZone: "Asia/Dubai",
    onError: (error) => errors.push(error),
  });
  const { args, tags } = placeholders(english);
  const values: SampleValues = {};
  for (const arg of args) values[arg] = 2;
  for (const tag of tags) values[tag] = (chunks) => chunks;
  // The translator is typed against the app's catalogs (AppConfig); here keys are runtime strings.
  const markup = t.markup as unknown as (key: string, values: SampleValues) => string;
  markup(key, values);
  return errors.length > 0 ? errors.map((error) => error.message).join("; ") : null;
}

export function checkParity(
  en: Record<string, unknown>,
  ar: Record<string, unknown>,
  options: ParityOptions = {},
): string[] {
  const latinInArabic = new Set(options.latinInArabic ?? []);
  const arabicInEnglish = new Set(options.arabicInEnglish ?? []);
  const sides = { en: flatten(en), ar: flatten(ar) } as const;
  const problems: string[] = [];

  for (const [locale, other] of [
    ["en", "ar"],
    ["ar", "en"],
  ] as const) {
    for (const key of sides[locale].keys()) {
      if (!sides[other].has(key)) problems.push(`${key}: missing in ${other}`);
    }
  }

  for (const [key, english] of sides.en) {
    const arabic = sides.ar.get(key);
    if (arabic === undefined) continue;
    const messages = { en: english, ar: arabic };
    let bothStrings = true;
    for (const locale of ["en", "ar"] as const) {
      const message = messages[locale];
      if (typeof message !== "string") {
        problems.push(`${key}: ${locale} value is not a string`);
        bothStrings = false;
      } else if (message.trim() === "") {
        problems.push(`${key}: empty in ${locale}`);
        bothStrings = false;
      }
    }
    if (!bothStrings || typeof english !== "string" || typeof arabic !== "string") continue;

    const a = placeholders(english);
    const b = placeholders(arabic);
    if (a.args.join() !== b.args.join() || a.tags.join() !== b.tags.join()) {
      problems.push(
        `${key}: placeholders differ (en: ${[...a.args, ...a.tags.map((t) => `<${t}>`)].join(", ") || "none"}; ` +
          `ar: ${[...b.args, ...b.tags.map((t) => `<${t}>`)].join(", ") || "none"})`,
      );
    }
    if (!ARABIC_LETTER.test(arabic) && !latinInArabic.has(key)) {
      problems.push(`${key}: the Arabic message has no Arabic letter (untranslated?)`);
    }
    if (/\{\s*\w+\s*,\s*plural\s*,/.test(arabic)) {
      const missing = ARABIC_PLURAL_CATEGORIES.filter(
        (category) => !new RegExp(`(^|[\\s,}])${category}\\s*\\{`).test(arabic),
      );
      if (missing.length > 0) {
        problems.push(`${key}: the Arabic plural lacks ${missing.join(", ")}`);
      }
    }
    if (ARABIC_LETTER.test(english) && !arabicInEnglish.has(key)) {
      problems.push(`${key}: the English message contains Arabic letters`);
    }
    for (const [locale, catalogs] of [
      ["en", en],
      ["ar", ar],
    ] as const) {
      const problem = formatProblem(catalogs, locale, key, english);
      if (problem) problems.push(`${key}: does not format in ${locale} (${problem})`);
    }
  }
  return problems;
}
