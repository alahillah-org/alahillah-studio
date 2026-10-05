// Which kind of Supabase key and URL a factory was given. Publishable keys (sb_publishable_…) are
// public and run as anon/authenticated under RLS; secret keys (sb_secret_…) bypass RLS and belong
// only in the api Worker and CI (CLAUDE.md rule 5). Legacy JWT keys are not accepted.

export const isPublishableKey = (key: string): boolean =>
  /^sb_publishable_[A-Za-z0-9_-]+$/.test(key);
export const isSecretKey = (key: string): boolean => /^sb_secret_[A-Za-z0-9_-]+$/.test(key);

/** A hosted project URL or the local stack (`supabase start`). */
export function isSupabaseUrl(url: string): boolean {
  return /^(https:\/\/[a-z0-9]{20}\.supabase\.co|http:\/\/(127\.0\.0\.1|localhost):[0-9]{2,5})$/.test(
    url,
  );
}
