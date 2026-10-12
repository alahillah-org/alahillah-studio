// The signed-in session and signing out (docs/research/2026-10-12-P1-14-supabase-otp-auth.md
// section 3). supabase-js keeps the session in localStorage, refreshes it while the tab is visible
// and tells other tabs. Signing out clears every trace of the business from this browser: the
// in-memory query cache, the chosen company and any runtime cache (the shell cache holds no data).
import type { DataClient } from "@alahillah/data";
import type { Session } from "@supabase/supabase-js";
import type { QueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { clearRuntimeCaches } from "../pwa/register";
import { clearSignedInStorage } from "./storage";

/** undefined while the stored session is read; null when signed out. */
export function useSession(client: DataClient | null): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(client ? undefined : null);
  useEffect(() => {
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, [client]);
  return session;
}

/** Forget everything the signed-in user could see. Also run when another tab signs out. */
export async function forgetSignedInData(queries: QueryClient) {
  await queries.cancelQueries();
  queries.clear();
  clearSignedInStorage();
  await clearRuntimeCaches();
}

/**
 * "local": this device only. "global": every device (all refresh tokens revoked; access tokens
 * already issued stay valid until they expire, at most an hour). The default is global, so the
 * scope is always passed explicitly. supabase-js drops this device's session even when the
 * server call fails, so this browser is always cleared; "partial" means the other devices could
 * not be signed out.
 */
export async function signOut(
  client: DataClient,
  queries: QueryClient,
  scope: "local" | "global",
): Promise<"done" | "partial"> {
  const { error } = await client.auth.signOut({ scope });
  await forgetSignedInData(queries);
  return error && scope === "global" ? "partial" : "done";
}
