// Sign-in with a pasted link (P0-05 fallback until custom SMTP brings codes back, P1-13).
// The link's token hash signs in whoever the link was sent to, so a link forwarded by another
// owner would sign this owner into that account (security re-review). The link is therefore
// verified on a throwaway client that keeps its session in memory, and the session reaches the
// portal's own client only when it belongs to the email typed on the first step.

type Tokens = { access_token: string; refresh_token: string };
type AuthFailure = { code?: string | undefined; status?: number | undefined };

/** The parts of a throwaway Supabase client used here (supabase-js `auth`). */
export type LinkCheckAuth = {
  verifyOtp(params: { token_hash: string; type: "email" }): Promise<{
    data: { user: { email?: string | undefined } | null; session: Tokens | null };
    error: AuthFailure | null;
  }>;
  signOut(options: { scope: "local" }): Promise<unknown>;
};

/** The part of the portal's own Supabase client used here. */
export type PortalAuth = {
  setSession(tokens: Tokens): Promise<{ error: AuthFailure | null }>;
};

export type LinkSignInResult =
  { kind: "signed-in" } | { kind: "other-account" } | { kind: "failed"; error: AuthFailure };

/** Emails compare case-insensitively (Supabase stores them lowercased). */
export function sameEmail(a: string | undefined, b: string): boolean {
  return a !== undefined && a.trim().toLowerCase() === b.trim().toLowerCase();
}

export async function signInWithLink(
  check: LinkCheckAuth,
  portal: PortalAuth,
  tokenHash: string,
  email: string,
): Promise<LinkSignInResult> {
  const { data, error } = await check.verifyOtp({ token_hash: tokenHash, type: "email" });
  if (error) return { kind: "failed", error };
  if (!data.session || !sameEmail(data.user?.email, email)) {
    // Revoke the session the link created: it is not this owner's to keep.
    await check.signOut({ scope: "local" });
    return { kind: "other-account" };
  }
  const { access_token, refresh_token } = data.session;
  const adopted = await portal.setSession({ access_token, refresh_token });
  if (!adopted.error) return { kind: "signed-in" };
  // Not adopted: revoke it rather than leave a live session nobody holds.
  await check.signOut({ scope: "local" });
  return { kind: "failed", error: adopted.error };
}
