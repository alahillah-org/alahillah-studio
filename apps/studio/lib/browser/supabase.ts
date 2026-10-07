// The studio's Supabase client in the browser: publishable key and the staff member's own session
// (kept in localStorage, refreshed automatically). Server actions receive the access token from
// accessToken() and check it themselves (lib/server/auth.ts).
import { createBrowserClient, type DataClient } from "@alahillah/data";

let client: DataClient | null = null;

export function studioSupabase(): DataClient {
  if (!client) {
    // Inlined at build time (next build): set both before building or running the studio.
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
    client = createBrowserClient(url, key, { storageKey: "alahillah-studio-auth" });
  }
  return client;
}

/** A current access token for a server action (refreshed first when it is about to expire). */
export async function accessToken(): Promise<string> {
  const { data, error } = await studioSupabase().auth.getSession();
  if (error || !data.session) throw new Error("Not signed in");
  return data.session.access_token;
}

/** Where to go after signing in: only paths inside the studio. */
export function safeNext(
  next: string | null,
  origin = globalThis.location?.origin ?? "http://127.0.0.1",
): string {
  if (!next) return "/";
  // Resolved as a URL: browsers drop tabs and newlines, so "/\t/evil.example" is another site
  // (security review P1-07 L1).
  try {
    const url = new URL(next, origin);
    return url.origin === origin ? `${url.pathname}${url.search}${url.hash}` : "/";
  } catch (error) {
    console.warn("Ignoring a malformed return address", error);
    return "/";
  }
}
