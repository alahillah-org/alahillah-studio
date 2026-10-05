// Plain-fetch calls to PostgREST functions and the Storage API, for code that must not carry
// supabase-js (the api Worker: two dozen calls need no 740 KiB client; P0-05 research section 2).
// The secret-key factories that use this live in server.ts (server-only).
import type { Database } from "./database.types.ts";

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

type Functions = Database["public"]["Functions"];
export type RpcName = keyof Functions;
export type RpcArgs<F extends RpcName> = Functions[F]["Args"];

/**
 * Calls database functions. Arguments are typed from the generated types; the result is
 * `unknown`, because it crossed the network: callers parse what they use.
 */
export type Rpc = { rpc<F extends RpcName>(fn: F, args: RpcArgs<F>): Promise<unknown> };

/**
 * A database function or Storage call failed. The message holds the HTTP status, PostgREST's
 * code and its first 200 characters: never a key, a token or the arguments.
 */
export class RpcError extends Error {
  constructor(
    readonly operation: string,
    readonly status: number,
    readonly code: string | null,
    detail: string,
  ) {
    super(
      `${operation} failed: HTTP ${status}${code ? ` ${code}` : ""}${detail ? `: ${detail}` : ""}`,
    );
    this.name = "RpcError";
  }
}

async function failure(operation: string, res: Response): Promise<RpcError> {
  const text = await res.text();
  let code: string | null = null;
  let detail = "";
  try {
    const body = JSON.parse(text) as { code?: unknown; message?: unknown; error?: unknown };
    if (typeof body.code === "string") code = body.code;
    const message = typeof body.message === "string" ? body.message : body.error;
    if (typeof message === "string") detail = message.slice(0, 200);
  } catch (_notJson) {
    detail = "(no JSON body)";
  }
  return new RpcError(operation, res.status, code, detail);
}

export function createRpc(url: string, headers: Record<string, string>, fetchFn: Fetch): Rpc {
  return {
    async rpc(fn, args) {
      const res = await fetchFn(`${url}/rest/v1/rpc/${fn}`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(args),
      });
      if (!res.ok) throw await failure(fn, res);
      const text = await res.text();
      return text === "" ? null : (JSON.parse(text) as unknown);
    },
  };
}

export type Storage = {
  /** Deletes objects; keys that don't exist are ignored. Returns the keys that were deleted. */
  remove(bucket: string, paths: readonly string[]): Promise<string[]>;
};

const BUCKET = /^[a-z0-9][a-z0-9_-]{0,62}$/;

export function createStorage(
  url: string,
  headers: Record<string, string>,
  fetchFn: Fetch,
): Storage {
  return {
    async remove(bucket, paths) {
      if (!BUCKET.test(bucket)) throw new Error("storage remove: invalid bucket name");
      if (paths.length === 0) return [];
      // The Storage API takes up to 1000 keys per call.
      if (paths.length > 1000) throw new Error("storage remove: at most 1000 keys per call");
      const res = await fetchFn(`${url}/storage/v1/object/${bucket}`, {
        method: "DELETE",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ prefixes: paths }),
      });
      if (!res.ok) throw await failure(`storage remove ${bucket}`, res);
      const body = (await res.json()) as unknown;
      return Array.isArray(body)
        ? body.flatMap((row: unknown) =>
            typeof row === "object" && row !== null && "name" in row && typeof row.name === "string"
              ? [row.name]
              : [],
          )
        : [];
    },
  };
}
