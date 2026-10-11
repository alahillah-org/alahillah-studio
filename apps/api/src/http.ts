// HTTP building blocks: bilingual messages, generic error bodies, security headers and reading a
// JSON body with a size cap. Errors never carry a stack, SQL, a key or what the visitor sent.
import type { Locale } from "@alahillah/i18n";

type Bilingual = Record<Locale, string>;

/** Every message a website form can show, in both languages (CLAUDE.md rule 3). */
export const MESSAGES = {
  received: {
    en: "Thank you. We have received your request. Your reference is {reference}.",
    ar: "شكرًا لك. لقد استلمنا طلبك، ورقمه المرجعي هو {reference}.",
  },
  invalid_request: {
    en: "Some details are missing or not valid. Please check the form and try again.",
    ar: "بعض البيانات ناقصة أو غير صحيحة. يُرجى مراجعة النموذج والمحاولة مجددًا.",
  },
  rejected: {
    en: "We couldn't send your request. Please wait a moment and try again.",
    ar: "تعذّر إرسال طلبك. يُرجى الانتظار قليلًا ثم المحاولة مجددًا.",
  },
  verification_failed: {
    en: "We couldn't confirm that you're not a robot. Please complete the check and try again.",
    ar: "تعذّر التحقق من أنك لست روبوتًا. يُرجى إكمال خطوة التحقق ثم المحاولة مجددًا.",
  },
  origin_not_allowed: {
    en: "This form can't be sent from this website.",
    ar: "لا يمكن إرسال هذا النموذج من هذا الموقع.",
  },
  form_unavailable: {
    en: "This form is not available on this website.",
    ar: "هذا النموذج غير متاح على هذا الموقع.",
  },
  rate_limited: {
    en: "Too many attempts. Please wait a minute and try again.",
    ar: "محاولات كثيرة جدًا. يُرجى الانتظار دقيقة ثم المحاولة مجددًا.",
  },
  too_large: {
    en: "The request is too large.",
    ar: "حجم الطلب كبير جدًا.",
  },
  // Only a broken page sends something other than JSON: a visitor can't fix it.
  unsupported_media_type: {
    en: "We couldn't send your request. Please try again later.",
    ar: "تعذّر إرسال طلبك. يُرجى المحاولة لاحقًا.",
  },
  not_found: {
    en: "We couldn't find what you're looking for.",
    ar: "لم نتمكن من العثور على ما تبحث عنه.",
  },
  unavailable: {
    en: "The service is temporarily unavailable. Please try again later.",
    ar: "الخدمة غير متاحة مؤقتًا. يُرجى المحاولة لاحقًا.",
  },
} as const satisfies Record<string, Bilingual>;

export type ErrorCode = Exclude<keyof typeof MESSAGES, "received">;

const STATUS: Record<ErrorCode, 400 | 403 | 404 | 413 | 415 | 429 | 503> = {
  invalid_request: 400,
  rejected: 400,
  verification_failed: 403,
  origin_not_allowed: 403,
  form_unavailable: 403,
  rate_limited: 429,
  too_large: 413,
  unsupported_media_type: 415,
  not_found: 404,
  unavailable: 503,
};

/** A refusal the pipeline returns on purpose; anything else thrown becomes a generic 500. */
export class ApiError extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    /** Why, for the log only (a short reason code, never input). */
    readonly reason: string = code,
    /** Field names (paths) that failed validation; never their values. */
    readonly fields: readonly string[] = [],
  ) {
    super(code);
    this.name = "ApiError";
    this.status = STATUS[code];
  }
}

export type ErrorBody = {
  error: { code: ErrorCode | "internal_error"; message: Bilingual; fields?: string[] };
};

export function errorBody(code: ErrorCode, fields: readonly string[] = []): ErrorBody {
  return {
    error: { code, message: MESSAGES[code], ...(fields.length > 0 ? { fields: [...fields] } : {}) },
  };
}

export const INTERNAL_ERROR: ErrorBody = {
  error: { code: "internal_error", message: MESSAGES.unavailable },
};

export function errorResponse(error: ApiError): Response {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8" });
  if (error.code === "rate_limited") headers.set("Retry-After", "60");
  return new Response(JSON.stringify(errorBody(error.code, error.fields)), {
    status: error.status,
    headers,
  });
}

// Left-to-right isolate (U+2066 … U+2069), built from code points so no invisible character sits
// in the source: "QT-0042" keeps its order inside Arabic text, even where the message is shown as
// plain text (a toast, a WhatsApp message).
const LTR_ISOLATE = String.fromCodePoint(0x2066);
const POP_ISOLATE = String.fromCodePoint(0x2069);

/** The thank-you message with the request's reference (requestReference, @alahillah/data). */
export function receivedMessage(reference: string): Bilingual {
  return {
    en: MESSAGES.received.en.replace("{reference}", reference),
    ar: MESSAGES.received.ar.replace("{reference}", `${LTR_ISOLATE}${reference}${POP_ISOLATE}`),
  };
}

/**
 * Response headers for an API that serves JSON only: nothing may render, frame or cache it. The
 * router sets the site policies (apps/router/src/headers.ts); these are the API's.
 */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "Content-Security-Policy":
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
};

export function setSecurityHeaders(headers: Headers): void {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
}

/**
 * The body's bytes, at most `maxBytes`: the declared length is checked first, then the bytes are
 * counted as they arrive (a chunked body has no length). Too big → 413, no body → 400.
 */
async function readBytes(request: Request, maxBytes: number): Promise<Uint8Array> {
  const declared = request.headers.get("Content-Length");
  if (declared !== null && !(/^\d+$/.test(declared) && Number(declared) <= maxBytes)) {
    throw new ApiError("too_large", "content_length");
  }
  if (request.body === null) throw new ApiError("invalid_request", "empty_body");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new ApiError("too_large", "streamed_length");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function decodeUtf8(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes);
  } catch (_notUtf8) {
    throw new ApiError("invalid_request", "not_utf8");
  }
}

/**
 * Reads a JSON body of at most `maxBytes` (readBytes). Not JSON → 415, too big → 413, unreadable
 * → 400.
 */
export async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  const type = (request.headers.get("Content-Type") ?? "").split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") throw new ApiError("unsupported_media_type");
  const bytes = await readBytes(request, maxBytes);
  try {
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes),
    ) as unknown;
  } catch (_notJson) {
    throw new ApiError("invalid_request", "malformed_json");
  }
}

/** The raw text of a body of at most `maxBytes` (a signed webhook is verified on these bytes). */
export async function readText(request: Request, maxBytes: number): Promise<string> {
  return decodeUtf8(await readBytes(request, maxBytes));
}
