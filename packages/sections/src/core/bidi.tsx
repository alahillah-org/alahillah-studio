// Left-to-right runs inside right-to-left text (ADR-0010 requirement for P1-06): phone numbers,
// emails, URLs and AED amounts are reordered by the Unicode bidi algorithm in Arabic text, so
// `+971 4 123 4567` would read backwards. Wrap them in <bdi dir="ltr"> at render time, on plain
// text only (never a regex over HTML). Shared by the site renderer and the editor canvas.
import { Fragment, type ReactNode } from "react";

const DIGIT = "[0-9\\u0660-\\u0669]";
const PATTERNS = [
  // URLs: trailing punctuation (Latin or Arabic) stays outside.
  `(?:https?://|www\\.)[^\\s<>"']*[^\\s<>"'.,;:!?)\\]،؛؟]`,
  // Emails.
  `[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)*\\.[A-Za-z]{2,}`,
  // AED amounts, either order: "AED 99", "99 AED", "AED 1,250.50".
  `AED\\s?${DIGIT}+(?:[.,]${DIGIT}+)*|${DIGIT}+(?:[.,]${DIGIT}+)*\\s?AED`,
  // Phone numbers: optional +, digit groups split by spaces or hyphens (checked for length below).
  `\\+?${DIGIT}+(?:[ -]${DIGIT}+)+|\\+${DIGIT}{6,}`,
];
const LTR_RUN = new RegExp(`(?<![\\p{L}\\p{N}])(?:${PATTERNS.join("|")})(?![\\p{L}\\p{N}])`, "gu");

/** A phone-shaped match needs 7+ digits, so years ("1998") and short ranges ("9-5") stay as text. */
function isLtrRun(match: string): boolean {
  if (/[@/]|AED|^www\./i.test(match)) return true;
  return (match.match(/[0-9٠-٩]/g)?.length ?? 0) >= 7;
}

/** Splits text into plain strings and `<bdi dir="ltr">` runs. */
export function isolateLtr(text: string): ReactNode {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(LTR_RUN)) {
    const value = match[0];
    if (!isLtrRun(value)) continue;
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push(
      <bdi key={match.index} dir="ltr">
        {value}
      </bdi>,
    );
    last = match.index + value.length;
  }
  if (parts.length === 0) return text;
  if (last < text.length) parts.push(text.slice(last));
  return parts.map((part, index) => <Fragment key={index}>{part}</Fragment>);
}

/**
 * Renders a text prop: plain strings get their LTR runs isolated; anything else (an element from
 * Puck's inline editing on the canvas) is rendered as it is.
 */
export function Text({ value }: { value: ReactNode }) {
  return typeof value === "string" ? isolateLtr(value) : value;
}

/** True when a text prop has something to show. */
export function hasContent(value: ReactNode): boolean {
  if (value === null || value === undefined || value === false) return false;
  return typeof value === "string" ? value.trim() !== "" : true;
}
