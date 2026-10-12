// What the portal keeps in the browser itself (docs/research/2026-10-12-P1-14-pwa.md section 5).
// The language and "tour seen" survive sign-out (they say nothing about the business); the chosen
// company does not. Supabase keeps its own session under `sb-<ref>-auth-token` and removes it on
// sign-out. Request and catalog data live only in memory (the query cache), never in storage.

export const LOCALE_KEY = "portal.locale";
export const ONBOARDED_KEY = "portal.onboarded";
export const COMPANY_KEY = "portal.company";

/** Keys removed at sign-out. */
const SIGNED_IN_KEYS = [COMPANY_KEY];

export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch (_storageBlocked) {
    return null; // Private mode or blocked storage: behave as on a first visit.
  }
}

export function writeStored(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch (_storageBlocked) {
    // Not remembered across visits; the portal still works.
  }
}

export function clearSignedInStorage() {
  for (const key of SIGNED_IN_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch (_storageBlocked) {
      // Nothing was stored.
    }
  }
  try {
    sessionStorage.clear();
  } catch (_storageBlocked) {
    // Nothing was stored.
  }
}
