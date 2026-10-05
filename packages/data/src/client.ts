// The browser client: publishable key plus the signed-in user's session. Row-level security
// decides what it can read and write. Used by the portal and the studio (P1-07, P1-14).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types.ts";
import { isPublishableKey, isSecretKey, isSupabaseUrl } from "./keys.ts";

export type DataClient = SupabaseClient<Database>;

export type BrowserClientOptions = {
  /** Keep the session in storage and refresh it (default). Tests and throwaway checks pass false. */
  persistSession?: boolean;
  /** Storage key for the session, when one page needs two independent clients. */
  storageKey?: string;
};

export function createBrowserClient(
  url: string,
  publishableKey: string,
  options: BrowserClientOptions = {},
): DataClient {
  if (!isSupabaseUrl(url)) throw new Error("createBrowserClient: not a Supabase project URL");
  if (isSecretKey(publishableKey)) {
    throw new Error("createBrowserClient: a secret key must never reach browser code");
  }
  if (!isPublishableKey(publishableKey)) {
    throw new Error("createBrowserClient: expected a publishable key (sb_publishable_…)");
  }
  const persist = options.persistSession ?? true;
  return createClient<Database>(url, publishableKey, {
    auth: {
      persistSession: persist,
      autoRefreshToken: persist,
      // Owners sign in with email codes, staff with password and TOTP: nothing to read from the URL.
      detectSessionInUrl: false,
      ...(options.storageKey === undefined ? {} : { storageKey: options.storageKey }),
    },
  });
}
