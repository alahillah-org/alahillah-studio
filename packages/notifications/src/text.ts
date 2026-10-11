// Escaping and bidirectional isolation for email (docs/research/2026-10-11-P1-13-react-email.md,
// section 4). Gmail, Outlook and Yahoo ignore <bdi>: what isolates a left-to-right value there is
// a <span dir="ltr"> around it. Apple Mail, Samsung Mail and Thunderbird honour the <bdi> inside it.
// Plain text and subjects have no markup: they use the Unicode isolates U+2066 … U+2069.

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Text for an HTML element or a quoted attribute value. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

// Built from code points, so no invisible character sits in the source.
const LTR_ISOLATE = String.fromCodePoint(0x2066);
const FIRST_STRONG_ISOLATE = String.fromCodePoint(0x2068);
const POP_ISOLATE = String.fromCodePoint(0x2069);

/**
 * Bidirectional controls a visitor could type into a name or message (U+061C, U+200E/F,
 * U+202A…E, U+2066…9), built from code points so no invisible character sits in the source.
 * They are removed from what we print, so a value can never reorder the text around it or
 * escape its isolate.
 */
const BIDI_CONTROLS = new RegExp(
  `[${[0x061c, 0x200e, 0x200f].map((code) => String.fromCodePoint(code)).join("")}${String.fromCodePoint(0x202a)}-${String.fromCodePoint(0x202e)}${String.fromCodePoint(0x2066)}-${String.fromCodePoint(0x2069)}]`,
  "g",
);

export function stripBidiControls(value: string): string {
  return value.replace(BIDI_CONTROLS, "");
}

/** A left-to-right value (reference, phone, email, URL) inside text of either direction: HTML. */
export function ltrHtml(value: string): string {
  return `<span dir="ltr"><bdi dir="ltr">${escapeHtml(stripBidiControls(value))}</bdi></span>`;
}

/** Text whose direction is the visitor's (a name, a service name): HTML, isolated both ways. */
export function autoHtml(value: string): string {
  return `<bdi dir="auto">${escapeHtml(stripBidiControls(value))}</bdi>`;
}

/** A left-to-right value inside plain text or a subject. */
export function ltrText(value: string): string {
  return `${LTR_ISOLATE}${stripBidiControls(value)}${POP_ISOLATE}`;
}

/** Text whose direction is the visitor's, inside plain text or a subject. */
export function autoText(value: string): string {
  return `${FIRST_STRONG_ISOLATE}${stripBidiControls(value)}${POP_ISOLATE}`;
}

/** Fills `{name}` placeholders with values that are already escaped or isolated. */
export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{([a-z]+)\}/g, (match, name: string) => values[name] ?? match);
}

/** A mailto: link whose local part can't add a subject or body (`a@x.com?body=…`). */
export function mailtoHref(address: string): string {
  const at = address.lastIndexOf("@");
  if (at < 1) return `mailto:${encodeURIComponent(address)}`;
  return `mailto:${encodeURIComponent(address.slice(0, at))}@${encodeURIComponent(address.slice(at + 1))}`;
}
