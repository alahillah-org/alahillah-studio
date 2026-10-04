// Pure logic of the spike page (P0-05): website status from the `sites` row, service names from
// the edit form, OTP errors to messages, and the portal's own configuration check.

/** The `sites` columns the portal reads (RLS: members of the company only). */
export type SiteRow = {
  id: string;
  live_release_id: string | null;
  changes_pending_since: string | null;
  catalog_version: number;
  build_catalog_version: number | null;
  last_build_status: string;
  last_build_status_at: string;
};

export type LocalizedName = { en?: string; ar?: string };

export type ServiceRow = { id: string; name: LocalizedName; sort: number };

export type SiteStatus =
  | { kind: "updated"; at: Date }
  | { kind: "pending" }
  | { kind: "updating" }
  | { kind: "failed"; retryPending: boolean }
  | { kind: "unpublished" }
  | { kind: "unknown" };

/** "Website updating…" → "Website updated" (portal rules), from the release state. */
export function siteStatus(site: SiteRow | null): SiteStatus {
  if (!site) return { kind: "unknown" };
  switch (site.last_build_status) {
    case "queued":
    case "building":
      return { kind: "updating" };
    case "failed":
      // A newer change than the failed build will be retried by the cron (after the debounce).
      return {
        kind: "failed",
        retryPending: site.catalog_version > (site.build_catalog_version ?? -1),
      };
  }
  if (site.changes_pending_since !== null) return { kind: "pending" };
  if (site.live_release_id === null) return { kind: "unpublished" };
  return { kind: "updated", at: new Date(site.last_build_status_at) };
}

/**
 * The name to save: trimmed, with an empty language left out (a missing Arabic name hides the
 * service on the Arabic site, plan §16). Null when both are empty: nothing to save.
 */
export function toLocalizedName(en: string, ar: string): LocalizedName | null {
  const name: LocalizedName = {};
  if (en.trim()) name.en = en.trim();
  if (ar.trim()) name.ar = ar.trim();
  return name.en === undefined && name.ar === undefined ? null : name;
}

/** The sign-in errors the page can show; resolved against the current language at render time. */
export type OtpErrorKey =
  | "errorCodeInvalid"
  | "errorTooManyRequests"
  | "errorSendFailed"
  | "errorVerifyFailed"
  | "errorLinkInvalid"
  | "errorLinkOtherEmail"
  | "errorNetwork";

/** Supabase Auth error → message key. Codes from docs/research/2026-10-01-P0-05-*.md section 6. */
export function otpErrorKey(
  error: { code?: string | undefined; status?: number | undefined },
  step: "send" | "verify",
): OtpErrorKey {
  if (error.code === "otp_expired") return "errorCodeInvalid";
  if (
    error.status === 429 ||
    error.code === "over_email_send_rate_limit" ||
    error.code === "over_request_rate_limit"
  ) {
    return "errorTooManyRequests";
  }
  if (error.status === undefined || error.status === 0) return "errorNetwork";
  return step === "send" ? "errorSendFailed" : "errorVerifyFailed";
}

/** What the owner typed in the sign-in field: a code, or the sign-in link from the email. */
export type SignInInput = { kind: "code"; token: string } | { kind: "link"; tokenHash: string };

/**
 * Hosted Supabase sends only its default email (a sign-in link, no code) until custom SMTP is set
 * up (P0-05 finding). Pasting that link's address works like a code: its `token` is the one-time
 * token hash. Clicking the link instead would use it up. Codes return with custom SMTP (P1-13).
 */
/** Whether the owner pasted a link (to tell a refused link from a wrong code). */
export function isLinkInput(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

export function parseSignInInput(value: string, supabaseUrl: string): SignInInput | null {
  const trimmed = value.trim();
  if (isLinkInput(trimmed)) {
    let url: URL;
    try {
      url = new URL(trimmed);
    } catch (_notAUrl) {
      return null;
    }
    const tokenHash = url.searchParams.get("token") ?? "";
    // Only our own project's verify link, and only a well-formed token.
    if (url.origin !== new URL(supabaseUrl).origin || url.pathname !== "/auth/v1/verify")
      return null;
    return /^[A-Za-z0-9_-]{20,200}$/.test(tokenHash) ? { kind: "link", tokenHash } : null;
  }
  const token = normalizeCode(trimmed);
  return /^[0-9]{6,10}$/.test(token) ? { kind: "code", token } : null;
}

/**
 * The code as typed or pasted: Arabic keyboards may enter Arabic-Indic digits (U+0660–0669,
 * U+06F0–06F9), and pasted codes may contain spaces. Supabase expects Latin digits only.
 * P1-14: move to @alahillah/i18n as a shared input helper.
 */
export function normalizeCode(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\s+/g, "");
}

/** Sending a code for an unknown email answers 422 otp_disabled: show the same next step. */
export function isUnknownEmail(error: { code?: string | undefined }): boolean {
  return error.code === "otp_disabled";
}

/**
 * The portal only ever holds the publishable key. Refuse anything else, so a secret key put in
 * the wrong variable fails loudly instead of shipping (CLAUDE.md rule 5).
 */
export function configProblem(url: string | undefined, key: string | undefined): string | null {
  if (
    !url ||
    !/^(https:\/\/[a-z0-9]{20}\.supabase\.co|http:\/\/127\.0\.0\.1:[0-9]{2,5})$/.test(url)
  ) {
    return "VITE_SUPABASE_URL";
  }
  if (!key || !key.startsWith("sb_publishable_")) return "VITE_SUPABASE_PUBLISHABLE_KEY";
  return null;
}

// Parsers: supabase-js returns untyped rows without generated types, so rows are checked here.

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseName(value: unknown): LocalizedName | null {
  if (!isRecord(value)) return null;
  const name: LocalizedName = {};
  if (typeof value.en === "string") name.en = value.en;
  if (typeof value.ar === "string") name.ar = value.ar;
  return name;
}

/** Services as the portal lists them; malformed rows are dropped. */
export function parseServices(value: unknown): ServiceRow[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row: unknown): ServiceRow[] => {
    if (!isRecord(row) || typeof row.id !== "string" || typeof row.sort !== "number") return [];
    const name = parseName(row.name);
    return name ? [{ id: row.id, name, sort: row.sort }] : [];
  });
}

const nullableString = (value: unknown): value is string | null =>
  value === null || typeof value === "string";

export function parseSite(value: unknown): SiteRow | null {
  if (!isRecord(value)) return null;
  const {
    id,
    live_release_id,
    changes_pending_since,
    catalog_version,
    build_catalog_version,
    last_build_status,
    last_build_status_at,
  } = value;
  if (
    typeof id !== "string" ||
    !nullableString(live_release_id) ||
    !nullableString(changes_pending_since) ||
    typeof catalog_version !== "number" ||
    !(build_catalog_version === null || typeof build_catalog_version === "number") ||
    typeof last_build_status !== "string" ||
    typeof last_build_status_at !== "string"
  ) {
    return null;
  }
  return {
    id,
    live_release_id,
    changes_pending_since,
    catalog_version,
    build_catalog_version,
    last_build_status,
    last_build_status_at,
  };
}
