// @alahillah/data/server: the secret-key clients, for the api Worker and CI only (CLAUDE.md rule 5).
// They bypass row-level security. Browser bundles resolve this entry to server.browser.ts, which
// throws (package.json "exports"); ESLint forbids importing it from the portal, studio and site
// renderer. See docs/research/2026-10-05-P1-04-supabase-schema.md section 5.
import { createClient } from "@supabase/supabase-js";
import type { DataClient } from "./client.ts";
import type { Database } from "./database.types.ts";
import { isPublishableKey, isSecretKey, isSupabaseUrl } from "./keys.ts";
import { createRpc, createStorage, type Fetch, type Rpc, type Storage } from "./rpc.ts";

export { RpcError, type Fetch, type Rpc, type RpcArgs, type RpcName, type Storage } from "./rpc.ts";

/** Sent instead of a browser User-Agent: Supabase refuses secret keys from browsers. */
export const SERVER_USER_AGENT = "alahillah-server-client";

/** A second line of defence behind the export conditions: no DOM, no secret key. */
function checkServer(factory: string, url: string, secretKey: string): void {
  // `in`, not `typeof document`: Workers code is typed without the DOM library.
  if ("document" in globalThis) {
    throw new Error(`${factory}: server-only (a document exists, so this is a browser)`);
  }
  if (!isSupabaseUrl(url)) throw new Error(`${factory}: not a Supabase project URL`);
  if (isPublishableKey(secretKey) || !isSecretKey(secretKey)) {
    throw new Error(`${factory}: expected a secret key (sb_secret_…)`);
  }
}

/**
 * Secret keys are not JWTs: only the apikey header, never Authorization (which would also make a
 * forwarded visitor token win). Supabase refuses secret keys from browser-like User-Agents.
 */
function serverHeaders(secretKey: string): Record<string, string> {
  return { apikey: secretKey, "User-Agent": SERVER_USER_AGENT };
}

export function createServerClient(url: string, secretKey: string): DataClient {
  checkServer("createServerClient", url, secretKey);
  return createClient<Database>(url, secretKey, {
    // No user session: never persist, refresh or read one. Never forward a visitor's
    // Authorization header to this client, or its requests run as that visitor.
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { "User-Agent": SERVER_USER_AGENT } },
  });
}

/**
 * Database functions with the secret key (role service_role), over plain fetch: for the api
 * Worker, which must not bundle supabase-js.
 */
export function createServerRpc(url: string, secretKey: string, fetchFn: Fetch): Rpc {
  checkServer("createServerRpc", url, secretKey);
  return createRpc(url, serverHeaders(secretKey), fetchFn);
}

/** The Storage API with the secret key (deleting purged photo files). */
export function createServerStorage(url: string, secretKey: string, fetchFn: Fetch): Storage {
  checkServer("createServerStorage", url, secretKey);
  return createStorage(url, serverHeaders(secretKey), fetchFn);
}
