// What a request form sends to the api Worker and how it reads the answer (the contract is
// docs/runbooks/workers.md section 7). Pure functions, so every rule is unit-tested; the client
// component (form-client.tsx) only wires them to the page.
//
// The server's rules are @alahillah/data's submitRequestBody (mirrored from the database). This
// file holds a copy of the parts a visitor can trip over, so the page can explain a problem in the
// page's language before posting; request.test.ts checks the copy against submitRequestBody.
import type { Locale } from "@alahillah/i18n";

export type RequestKind = "contact" | "quote";

/** The api Worker's form type for each section. */
export const FORM_TYPE = { contact: "enquiry", quote: "quote" } as const satisfies Record<
  RequestKind,
  string
>;

export const LIMITS = { name: 120, email: 254, message: 2000, phone: 21 } as const;

/** The fields a visitor fills in. */
export type FieldName = "name" | "phone" | "email" | "message" | "service";

/** Label keys (SectionLabels) of the messages a field can show. */
export type FieldError =
  | "formErrorName"
  | "formErrorNameLength"
  | "formErrorContact"
  | "formErrorPhone"
  | "formErrorEmail"
  | "formErrorMessageLength"
  | "formErrorService";

export type FieldErrors = Partial<Record<FieldName, FieldError>>;

/** Raw values from the form, as typed. */
export type FormValues = {
  name: string;
  phone: string;
  email: string;
  message: string;
  /** A service id, or "" for "not sure / something else". */
  service: string;
  marketing: boolean;
  /** The honeypot: people never see it, so it stays empty. */
  honeypot: string;
};

// Built from escapes, so no invisible character is written into the source.
const SPACE =
  "\\t\\n\\v\\f\\r \\u0085\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff";
const EDGE_SPACE = new RegExp(`^[${SPACE}]+|[${SPACE}]+$`, "g");
/** Direction marks, embeddings, isolates and zero-width characters: invisible, and refused. */
const INVISIBLE = new RegExp(
  "[\\u200b-\\u200f\\u202a-\\u202e\\u2060-\\u2069\\ufeff\\u061c\\u180e]",
  "g",
);
// eslint-disable-next-line no-control-regex -- refusing control characters is the point of the rule
const CONTROL_SINGLE_LINE = new RegExp("[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029]");
// eslint-disable-next-line no-control-regex -- as above, but tab and line feed are allowed
const CONTROL_MULTI_LINE = new RegExp("[\\u0000-\\u0008\\u000b-\\u001f\\u007f-\\u009f]");
/** Bidi embeddings, overrides and isolates (refused in the message too). */
const BIDI_CONTROL = new RegExp("[\\u202a-\\u202e\\u2066-\\u2069]", "g");

const PHONE = /^\+?[0-9][0-9 ()-]{5,19}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const SERVICE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function trimText(value: string): string {
  return value.replace(EDGE_SPACE, "");
}

/** Length in characters (code points), as the database counts it. */
function codePoints(value: string): number {
  return [...value].length;
}

/** Arabic-Indic (U+0660–0669) and Persian (U+06F0–06F9) digits as 0–9, one for one. */
export function toWesternDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}

/**
 * A phone number as the server accepts it: Arabic-Indic and Persian digits become 0–9 (Arabic
 * keyboards type them), and the characters the server refuses but people type or paste are
 * dropped: direction marks (WhatsApp adds them), parentheses, dots and slashes.
 */
export function cleanPhone(value: string): string {
  return trimText(
    toWesternDigits(value)
      .replace(INVISIBLE, "")
      .replace(/[().\\/]/g, " ")
      .replace(/\s+/g, " "),
  );
}

/** A name without invisible characters, trimmed. */
export function cleanName(value: string): string {
  return trimText(value.replace(INVISIBLE, ""));
}

export function cleanEmail(value: string): string {
  return trimText(value.replace(INVISIBLE, "")).toLowerCase();
}

/** Line breaks stored as \n, no bidi controls (refused by the server). */
export function cleanMessage(value: string): string {
  return trimText(value.replace(/\r\n?/g, "\n").replace(BIDI_CONTROL, ""));
}

export type CleanValues = {
  customer_name: string;
  phone: string | undefined;
  email: string | undefined;
  message: string | undefined;
  service_id: string | undefined;
};

/** Cleans the values and checks them; the errors name label keys for the page's language. */
export function validate(
  values: FormValues,
  kind: RequestKind,
): { values: CleanValues; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const name = cleanName(values.name);
  const phone = cleanPhone(values.phone);
  const email = cleanEmail(values.email);
  const message = cleanMessage(values.message);
  const service = values.service.trim();

  if (name === "" || CONTROL_SINGLE_LINE.test(name)) errors.name = "formErrorName";
  else if (codePoints(name) > LIMITS.name) errors.name = "formErrorNameLength";

  if (phone === "" && email === "") errors.phone = "formErrorContact";
  if (phone !== "" && !PHONE.test(phone)) errors.phone = "formErrorPhone";
  if (
    email !== "" &&
    (codePoints(email) > LIMITS.email || !EMAIL.test(email) || CONTROL_SINGLE_LINE.test(email))
  ) {
    errors.email = "formErrorEmail";
  }
  if (codePoints(message) > LIMITS.message || CONTROL_MULTI_LINE.test(message)) {
    errors.message = "formErrorMessageLength";
  }
  // The choice comes from our own list; anything else is a stale or edited page.
  if (kind === "quote" && service !== "" && !SERVICE_ID.test(service)) {
    errors.service = "formErrorService";
  }

  return {
    values: {
      customer_name: name,
      phone: phone === "" ? undefined : phone,
      email: email === "" ? undefined : email,
      message: message === "" ? undefined : message,
      service_id: kind === "quote" && service !== "" ? service : undefined,
    },
    errors,
  };
}

/** The JSON body for POST /v1/forms/{type} (workers.md section 7). No other field is accepted. */
export function requestBody(input: {
  values: CleanValues;
  locale: Locale;
  consentTextVersion: string;
  marketing: boolean;
  honeypot: string;
  token: string;
  elapsedMs: number;
}): Record<string, unknown> {
  const { values } = input;
  return {
    locale: input.locale,
    customer_name: values.customer_name,
    ...(values.phone === undefined ? {} : { phone: values.phone }),
    ...(values.email === undefined ? {} : { email: values.email }),
    ...(values.message === undefined ? {} : { message: values.message }),
    ...(values.service_id === undefined ? {} : { service_id: values.service_id }),
    consent_text_version: input.consentTextVersion,
    marketing_opt_in: input.marketing,
    turnstile_token: input.token,
    website: input.honeypot,
    // A duration the page measured, in whole milliseconds; never a time of day.
    elapsed_ms: Math.max(0, Math.floor(input.elapsedMs)),
  };
}

/** The api Worker's error codes, plus the page's own for a failed connection. */
export const ERROR_CODES = [
  "invalid_request",
  "rejected",
  "verification_failed",
  "origin_not_allowed",
  "form_unavailable",
  "rate_limited",
  "unavailable",
  "network",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** The page's own text for each code, used when the answer has no text in the page's language. */
export const ERROR_LABEL = {
  invalid_request: "formErrorInvalid",
  rejected: "formErrorRejected",
  verification_failed: "formErrorVerification",
  origin_not_allowed: "formErrorUnavailable",
  form_unavailable: "formErrorUnavailable",
  rate_limited: "formErrorRateLimited",
  unavailable: "formErrorServer",
  network: "formErrorNetwork",
} as const satisfies Record<ErrorCode, string>;

/** The server's field names → the form's fields (others have no field to point at). */
const SERVER_FIELDS: Record<string, FieldName> = {
  customer_name: "name",
  phone: "phone",
  email: "email",
  message: "message",
  service_id: "service",
};

/** Which message a field shows when the server names it. */
const SERVER_FIELD_ERROR: Record<FieldName, FieldError> = {
  name: "formErrorName",
  phone: "formErrorPhone",
  email: "formErrorEmail",
  message: "formErrorMessageLength",
  service: "formErrorService",
};

export type Answer =
  | { kind: "success"; reference: string; message: string | null }
  | {
      kind: "error";
      code: ErrorCode;
      /** The answer's text in the page's language, never another language's. */
      message: string | null;
      fields: FieldErrors;
      /**
       * Turnstile tokens are single use. After invalid_request or rejected the token was not
       * spent (both are checked before Turnstile): keep it while the visitor fixes the form.
       * After anything else, reset the widget for a new one.
       */
      token: "keep" | "reset";
    };

const REFERENCE = /^(?:TEST-)?[A-Z]{2}-[0-9]{4,}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function textIn(value: unknown, locale: Locale): string | null {
  if (!isRecord(value)) return null;
  const text = value[locale];
  return typeof text === "string" && text.trim() !== "" ? text : null;
}

/** Reads the api Worker's answer (status and parsed JSON body, or null when it wasn't JSON). */
export function readAnswer(status: number, body: unknown, locale: Locale): Answer {
  if (status === 201 && isRecord(body)) {
    const reference = body["reference"];
    if (typeof reference === "string" && REFERENCE.test(reference)) {
      return { kind: "success", reference, message: textIn(body["message"], locale) };
    }
  }
  const error = isRecord(body) && isRecord(body["error"]) ? body["error"] : null;
  const rawCode = error?.["code"];
  const code: ErrorCode =
    typeof rawCode === "string" && (ERROR_CODES as readonly string[]).includes(rawCode)
      ? (rawCode as ErrorCode)
      : status === 429
        ? "rate_limited"
        : "unavailable";
  const fields: FieldErrors = {};
  const named = error?.["fields"];
  if (Array.isArray(named)) {
    for (const name of named) {
      const field = typeof name === "string" ? SERVER_FIELDS[name] : undefined;
      if (field) fields[field] = SERVER_FIELD_ERROR[field];
    }
  }
  return {
    kind: "error",
    code,
    message: textIn(error?.["message"], locale),
    fields,
    token: code === "invalid_request" || code === "rejected" ? "keep" : "reset",
  };
}

/** The answer when the request never got one (offline, timeout, CORS refusal). */
export function networkFailure(): Answer {
  return { kind: "error", code: "network", message: null, fields: {}, token: "reset" };
}

/** Left-to-right isolate (U+2066 … U+2069) around a reference inside text of either direction. */
export function isolateReference(reference: string): string {
  return `\u2066${reference}\u2069`;
}
