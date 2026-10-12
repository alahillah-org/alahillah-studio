// The portal's only Supabase client: the publishable key plus the signed-in user's session. RLS
// decides what it can read and write. It never calls GitHub or a Worker admin endpoint and never
// holds a secret key (CLAUDE.md rule 5; vite.config.ts refuses one at build time too).
import { createBrowserClient, type DataClient } from "@alahillah/data";

/**
 * The name of the missing or invalid setting, or null. Refuses anything but a publishable key, so
 * a secret key put in the wrong variable fails loudly instead of shipping.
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

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const configError = configProblem(url, key);

/** Persisted session with automatic refresh (supabase-js stores it in localStorage). */
export const supabase: DataClient | null =
  configError === null && url && key ? createBrowserClient(url, key) : null;

/** The project URL (CSP and the session's storage key derive from it). */
export const supabaseUrl = configError === null && url ? url : "";
