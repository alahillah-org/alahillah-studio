// Email one-time code sign-in: what the owner typed, and Supabase Auth errors as message keys
// (docs/research/2026-10-12-P1-14-supabase-otp-auth.md section 1). Codes only: magic links are
// never used, because mail scanners open them and use them up (plan §16).

/** The sign-in errors the screen can show: keys of `portal.errors`, resolved at render time. */
export type OtpErrorKey =
  | "codeInvalid"
  | "codeFormat"
  | "tooManyRequests"
  | "sendTooSoon"
  | "sendFailed"
  | "verifyFailed"
  | "network";

/**
 * Supabase Auth error → message key. A wrong, expired or already used code is the same error
 * (403 otp_expired), so one message covers all three, with "send a new code" as the way out.
 * There is no per-code attempt limit: "too many attempts" is the per-IP verify limit (429).
 */
export function otpErrorKey(
  error: { code?: string | undefined; status?: number | undefined },
  step: "send" | "verify",
): OtpErrorKey {
  if (error.code === "otp_expired") return "codeInvalid";
  if (error.code === "over_email_send_rate_limit") return "sendTooSoon";
  if (error.status === 429 || error.code === "over_request_rate_limit") return "tooManyRequests";
  if (error.status === undefined || error.status === 0) return "network";
  return step === "send" ? "sendFailed" : "verifyFailed";
}

/** Sending a code for an unknown email answers 422 otp_disabled: show the same next step. */
export function isUnknownEmail(error: { code?: string | undefined }): boolean {
  return error.code === "otp_disabled";
}

/**
 * The code as typed or pasted: Arabic keyboards may enter Arabic-Indic digits (U+0660–0669,
 * U+06F0–06F9), and pasted codes may contain spaces or dashes. Supabase expects Latin digits.
 */
export function normalizeCode(value: string): string {
  return value
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\s-]+/g, "");
}

/** The code to verify, or null. The project sets the length (6 to 10 digits), so any is accepted. */
export function parseCode(value: string): string | null {
  const code = normalizeCode(value);
  return /^[0-9]{6,10}$/.test(code) ? code : null;
}
