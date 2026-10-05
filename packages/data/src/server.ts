// @alahillah/data/server: the secret-key client, for the api Worker and CI only (CLAUDE.md rule 5).
// It bypasses row-level security. Browser bundles resolve this entry to server.browser.ts, which
// throws (package.json "exports"); ESLint forbids importing it from the portal, studio and site
// renderer. See docs/research/2026-10-05-P1-04-supabase-schema.md section 5.
import { createClient } from "@supabase/supabase-js";
import type { DataClient } from "./client.ts";
import type { Database } from "./database.types.ts";
import { isPublishableKey, isSecretKey, isSupabaseUrl } from "./keys.ts";

/** Sent instead of a browser User-Agent: Supabase refuses secret keys from browsers. */
export const SERVER_USER_AGENT = "alahillah-server-client";

export function createServerClient(url: string, secretKey: string): DataClient {
  // A second line of defence behind the export conditions: no DOM, no secret key.
  if (typeof document !== "undefined") {
    throw new Error("createServerClient: server-only (a document exists, so this is a browser)");
  }
  if (!isSupabaseUrl(url)) throw new Error("createServerClient: not a Supabase project URL");
  if (isPublishableKey(secretKey) || !isSecretKey(secretKey)) {
    throw new Error("createServerClient: expected a secret key (sb_secret_…)");
  }
  return createClient<Database>(url, secretKey, {
    // No user session: never persist, refresh or read one. Never forward a visitor's
    // Authorization header to this client, or its requests run as that visitor.
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { "User-Agent": SERVER_USER_AGENT } },
  });
}
