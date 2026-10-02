// Calls database functions with the Supabase secret key (role service_role) through PostgREST.
// Plain fetch instead of supabase-js: two RPCs need no 740 KiB client (P0-05 research section 2).
// P1-05 moves this into the server-only factory of @alahillah/data.

import type { Fetch } from "./github";

export type Supabase = { rpc: (fn: string, args: object) => Promise<unknown> };

/** A database function failed. The message holds PostgREST's code and text, never the key. */
export class SupabaseError extends Error {
  constructor(
    readonly fn: string,
    readonly status: number,
    readonly code: string | null,
    detail: string,
  ) {
    super(`${fn} failed: HTTP ${status}${code ? ` ${code}` : ""}${detail ? `: ${detail}` : ""}`);
    this.name = "SupabaseError";
  }
}

export function createSupabase(url: string, secretKey: string, fetchFn: Fetch): Supabase {
  return {
    async rpc(fn, args) {
      const res = await fetchFn(`${url}/rest/v1/rpc/${fn}`, {
        method: "POST",
        headers: {
          // Secret keys are not JWTs: only the apikey header, never Authorization.
          apikey: secretKey,
          "Content-Type": "application/json",
          // Supabase refuses secret keys from browser-like User-Agents; never forward one.
          "User-Agent": "alahillah-api",
        },
        body: JSON.stringify(args),
      });
      const text = await res.text();
      if (!res.ok) {
        let code: string | null = null;
        let detail = "";
        try {
          const body = JSON.parse(text) as { code?: unknown; message?: unknown };
          if (typeof body.code === "string") code = body.code;
          if (typeof body.message === "string") detail = body.message.slice(0, 200);
        } catch (_notJson) {
          detail = "(no JSON body)";
        }
        throw new SupabaseError(fn, res.status, code, detail);
      }
      return text === "" ? null : (JSON.parse(text) as unknown);
    },
  };
}
