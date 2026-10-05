// Structured logs without personal data (plan §23; Workers Logs keeps everything a Worker prints).
// One JSON line per event: an event name, a level and a few flat fields. Callers pass ids, slugs,
// counts and codes, never what a visitor typed; the redaction below is the safety net for a value
// that carries more than it should (an error message quoting input, a token in a URL).

export type LogLevel = "info" | "warn" | "error";
export type LogValue = string | number | boolean | null;
export type LogFields = Record<string, LogValue>;
export type Logger = (event: string, fields?: LogFields, level?: LogLevel) => void;

const MAX_STRING = 200;
const KEY = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;

/** Patterns replaced in every string value, most specific first. */
const REDACTIONS: [RegExp, string][] = [
  // Credentials: Supabase secret and publishable keys, GitHub tokens, JWTs, PEM blocks.
  [/sb_(secret|publishable)_[A-Za-z0-9_-]+/g, "[key]"],
  [/\bgh[opusr]_[A-Za-z0-9_]{10,}/g, "[token]"],
  [/\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g, "[jwt]"],
  [/-{5}BEGIN [A-Z ]+-{5}[\s\S]*?(-{5}END [A-Z ]+-{5}|$)/g, "[pem]"],
  // Turnstile secrets and tokens.
  [/\b0x[A-Za-z0-9_-]{16,}/g, "[secret]"],
  // Email addresses.
  [/[^\s@"'<>(),;:]+@[^\s@"'<>(),;:]+\.[^\s@"'<>(),;:]+/g, "[email]"],
];

/**
 * Anything that looks like a phone number (7+ digits, spaces, dashes, dots or brackets), and so
 * also IP addresses and dates. UUIDs (site and request ids) are matched first and kept whole.
 */
const UUID_OR_NUMBER =
  /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})|(\+?\(?\d[\d\s().-]{5,}\d)/gi;

export function redact(value: string): string {
  let text = value;
  for (const [pattern, replacement] of REDACTIONS) text = text.replace(pattern, replacement);
  text = text.replace(UUID_OR_NUMBER, (_match, uuid: string | undefined) => uuid ?? "[number]");
  return text.length > MAX_STRING ? `${text.slice(0, MAX_STRING)}…` : text;
}

/** The line that is printed: flat fields, safe keys, redacted strings. */
export function logLine(event: string, fields: LogFields = {}, level: LogLevel = "info"): string {
  const entry: Record<string, LogValue> = { level, event: redact(event) };
  for (const [key, value] of Object.entries(fields)) {
    if (!KEY.test(key) || key === "level" || key === "event") continue;
    entry[key] = typeof value === "string" ? redact(value) : value;
  }
  return JSON.stringify(entry);
}

export function createLogger(sink: (line: string) => void): Logger {
  return (event, fields, level) => sink(logLine(event, fields, level));
}

/** An error's class name only: messages can quote input, tokens or keys. */
export function errorName(error: unknown): string {
  return error instanceof Error ? redact(error.name) : "unknown";
}
