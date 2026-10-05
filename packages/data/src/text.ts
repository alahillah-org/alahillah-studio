// Text rules, mirrored from the database helpers (supabase/migrations/*_p1_04_text_rules_and_tenancy.sql):
// private.trim_text, private.is_plain_text, private.has_format_chars. Same code points, so a
// value Zod accepts is a value the check constraints accept. The shared fixtures are in
// text.test.ts and supabase/tests/database/21-text-rules.test.sql.

// Patterns are built from escaped strings so no invisible character is ever written into the source.
// Unicode white space as the database lists it. (JavaScript's trim() misses U+0085.)
const SPACE =
  "\\t\\n\\v\\f\\r \\u0085\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff";
const EDGE_SPACE = new RegExp(`^[${SPACE}]+|[${SPACE}]+$`, "g");
const BLANK = new RegExp(`^[${SPACE}]*$`);
// Single-line text also refuses the line and paragraph separators (U+2028, U+2029), which break
// a line like a newline does.
// eslint-disable-next-line no-control-regex -- refusing control characters is the point of the rule
const CONTROL_SINGLE_LINE = new RegExp("[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029]");
// eslint-disable-next-line no-control-regex -- as above, but tab (\u0009) and line feed (\u000a) are allowed
const CONTROL_MULTI_LINE = new RegExp("[\\u0000-\\u0008\\u000b-\\u001f\\u007f-\\u009f]");
/** Bidi embeddings, overrides and isolates: they change how text reads. Refused everywhere. */
const BIDI_CONTROL = new RegExp("[\\u202a-\\u202e\\u2066-\\u2069]");
/** Zero-width characters and direction marks: refused in the single-line fields visitors type. */
const FORMAT_CHARS = new RegExp("[\\u200b-\\u200f\\u2060-\\u2064\\ufeff\\u061c\\u180e]");

/** Trims Unicode white space at both ends (private.trim_text). */
export function trimText(value: string): string {
  return value.replace(EDGE_SPACE, "");
}

/** Line breaks are stored as \n. */
export function normalizeNewlines(value: string): string {
  return value.replace(/\r\n?/g, "\n");
}

/** Length in characters (code points), as Postgres counts it; `.length` counts UTF-16 units. */
export function codePoints(value: string): number {
  return [...value].length;
}

/** private.is_plain_text: 1..maxLength characters, not blank, no control or bidi characters. */
export function isPlainText(value: string, maxLength: number, multiline: boolean): boolean {
  const length = codePoints(value);
  return (
    length >= 1 &&
    length <= maxLength &&
    !BLANK.test(value) &&
    !BIDI_CONTROL.test(value) &&
    !(multiline ? CONTROL_MULTI_LINE : CONTROL_SINGLE_LINE).test(value)
  );
}

/** private.has_format_chars. */
export function hasFormatChars(value: string): boolean {
  return FORMAT_CHARS.test(value);
}
