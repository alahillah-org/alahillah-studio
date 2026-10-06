// The studio's security boundary (P1-07, research note 2026-10-06 studio auth). Server actions are
// public POST endpoints, so each one calls requireStaff() with the caller's access token before it
// reads or writes anything:
//   1. the token is verified by Supabase Auth (getClaims) and must be aal2 (password + TOTP);
//   2. the caller must have a staff_profiles row, read through RLS with their own token;
//   3. the returned client acts as that staff member, so the database applies RLS to every write.
// No secret key: the publishable key and the staff member's own session only (CLAUDE.md rule 5).
// The token travels in the action's arguments, not a cookie, so another local page can't use it.
import type { Database, DataClient } from "@alahillah/data";
import { createClient } from "@supabase/supabase-js";

export class NotStaffError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotStaffError";
  }
}

export type Staff = { userId: string; email: string | null; client: DataClient };

export function supabaseConfig(): { url: string; publishableKey: string } {
  const url = process.env["NEXT_PUBLIC_SUPABASE_URL"];
  const publishableKey = process.env["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !publishableKey?.startsWith("sb_publishable_")) {
    throw new Error(
      "The studio needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see apps/studio/README.md)",
    );
  }
  return { url, publishableKey };
}

/** A client acting as the signed-in staff member (their token, RLS applies). */
function clientFor(accessToken: string): DataClient {
  const { url, publishableKey } = supabaseConfig();
  return createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

export async function requireStaff(accessToken: unknown): Promise<Staff> {
  if (typeof accessToken !== "string" || accessToken.length < 20 || accessToken.length > 8192) {
    throw new NotStaffError("Sign in again.");
  }
  const client = clientFor(accessToken);
  const { data, error } = await client.auth.getClaims(accessToken);
  if (error || !data) throw new NotStaffError("Your session has expired. Sign in again.");
  const { claims } = data;
  if (claims.aal !== "aal2") {
    throw new NotStaffError("Two-factor sign-in is required.");
  }
  // RLS lets a signed-in user read only their own staff_profiles row.
  const staff = await client
    .from("staff_profiles")
    .select("user_id")
    .eq("user_id", claims.sub)
    .maybeSingle();
  if (staff.error || !staff.data) throw new NotStaffError("This account is not agency staff.");
  return {
    userId: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    client,
  };
}
