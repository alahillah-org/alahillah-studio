// Cloudflare Turnstile, checked on the server (plan §20.1 step 3). A token is single-use and lives
// 300 s. The answer's `hostname` is where Cloudflare served the challenge: it must be the exact host
// the form came from, so a token earned on one customer's site (widgets are shared) can't be
// replayed on another's. `action` is set by the page, so it is only a consistency check.
// Research note docs/research/2026-10-05-P1-05-api-worker.md section 3.
import type { Fetch } from "@alahillah/data/server";

export const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TIMEOUT_MS = 8_000;

/** What Cloudflare's always-pass test secret answers, whatever the page (observed 2026-10-05). */
export const TEST_MODE_HOSTNAME = "example.com";

export type TurnstileOutcome =
  | { ok: true }
  /** The visitor's token is missing, wrong, spent, expired or from another site: ask again. */
  | { ok: false; kind: "rejected"; reason: string }
  /** Our configuration or Cloudflare: alert, and answer 503. */
  | { ok: false; kind: "unavailable"; reason: string };

/** Codes that mean our secret or request is wrong, not the visitor's token. */
const OUR_FAULT = new Set(["missing-input-secret", "invalid-input-secret", "bad-request"]);

type SiteverifyAnswer = {
  success?: unknown;
  hostname?: unknown;
  action?: unknown;
  "error-codes"?: unknown;
  metadata?: { result_with_testing_key?: unknown };
};

export async function verifyTurnstile(options: {
  fetch: Fetch;
  secret: string;
  /** The visitor's token, already checked to be 1 to 2048 characters, or null. */
  token: string | null;
  remoteIp: string | null;
  expectedHostname: string;
  expectedAction: string;
  testMode: boolean;
}): Promise<TurnstileOutcome> {
  const { token } = options;
  // Missing, or not a string of 1 to 2048 characters (forms.ts parses it with Zod).
  if (token === null) return { ok: false, kind: "rejected", reason: "missing_token" };

  // One key per submission, reused on the retry, so a retried check isn't a "duplicate".
  const body = JSON.stringify({
    secret: options.secret,
    response: token,
    ...(options.remoteIp === null ? {} : { remoteip: options.remoteIp }),
    idempotency_key: crypto.randomUUID(),
  });

  let answer: SiteverifyAnswer | null = null;
  for (let attempt = 1; attempt <= 2 && answer === null; attempt++) {
    try {
      const res = await options.fetch(SITEVERIFY_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const parsed = (await res.json()) as SiteverifyAnswer;
      const codes = Array.isArray(parsed["error-codes"]) ? parsed["error-codes"] : [];
      // Cloudflare asks to retry its own internal errors.
      if (!(codes.includes("internal-error") && attempt === 1)) answer = parsed;
    } catch (_networkOrJson) {
      if (attempt === 2)
        return { ok: false, kind: "unavailable", reason: "siteverify_unreachable" };
    }
  }
  if (answer === null) return { ok: false, kind: "unavailable", reason: "siteverify_unreachable" };

  const codes = (Array.isArray(answer["error-codes"]) ? answer["error-codes"] : []).filter(
    (code): code is string => typeof code === "string",
  );
  if (answer.success !== true) {
    const ours = codes.find((code) => OUR_FAULT.has(code) || code === "internal-error");
    if (ours !== undefined) return { ok: false, kind: "unavailable", reason: ours };
    return { ok: false, kind: "rejected", reason: codes[0] ?? "not_successful" };
  }
  // A test secret answers yes to any token: never acceptable outside test mode.
  if (answer.metadata?.result_with_testing_key === true && !options.testMode) {
    return { ok: false, kind: "unavailable", reason: "testing_key_outside_test_mode" };
  }
  const expectedHostname = options.testMode ? TEST_MODE_HOSTNAME : options.expectedHostname;
  if (answer.hostname !== expectedHostname) {
    return { ok: false, kind: "rejected", reason: "hostname_mismatch" };
  }
  // The test secret returns no action.
  if (!options.testMode && answer.action !== options.expectedAction) {
    return { ok: false, kind: "rejected", reason: "action_mismatch" };
  }
  return { ok: true };
}
