// The portal's only Supabase client: publishable key plus the owner's session. RLS decides what
// it can read and write. It never calls GitHub and never holds a secret key (P0-05 "must not").
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { configProblem } from "./model";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/** The name of the missing or invalid setting, or null. */
export const configError = configProblem(url, key);

/** The project URL, once it passed the check (the sign-in link must point at it). */
export const supabaseUrl = configError === null && url ? url : "";

export const supabase: SupabaseClient | null =
  configError === null && url && key
    ? createClient(url, key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          // Codes, not magic links: nothing to read from the URL.
          detectSessionInUrl: false,
        },
      })
    : null;

/**
 * A throwaway client for checking a pasted sign-in link (link-sign-in.ts): its session stays in
 * memory under its own storage key, so the portal's client never holds another account's session.
 */
export function createLinkCheckClient(): SupabaseClient | null {
  return configError === null && url && key
    ? createClient(url, key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
          storageKey: "portal-link-check",
        },
      })
    : null;
}
