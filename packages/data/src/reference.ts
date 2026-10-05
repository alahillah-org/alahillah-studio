// The reference a visitor, an owner and an email quote for a request (P1-05 decision, 2026-10-05):
// one string in both languages, so "QT-0042" on the thank-you page, in the owner's WhatsApp and in
// the portal is the same. Numbers count per company, type and test flag (ADR-0014), so the type's
// code and a TEST marker make it unambiguous. Latin letters and digits: inside Arabic text, show it
// in a left-to-right isolate (<bdi dir="ltr">, or U+2066…U+2069 in plain text).
import type { RequestType } from "./schemas.ts";

/** Two-letter codes per request type (plan §20.3: BK for bookings, from P2-01). */
export const REQUEST_REFERENCE_CODES = {
  // Not "EN": everywhere else in the product EN and AR are the languages.
  enquiry: "EQ",
  quote: "QT",
} as const satisfies Record<RequestType, string>;

/** `QT-0042`, `EQ-12345` (at least four digits), or `TEST-QT-0003` for a test submission. */
export function requestReference(request: {
  type: RequestType;
  number: number;
  isTest: boolean;
}): string {
  if (!Number.isSafeInteger(request.number) || request.number < 1) {
    throw new Error("requestReference: a request number is a whole number from 1");
  }
  const reference = `${REQUEST_REFERENCE_CODES[request.type]}-${String(request.number).padStart(4, "0")}`;
  return request.isTest ? `TEST-${reference}` : reference;
}
