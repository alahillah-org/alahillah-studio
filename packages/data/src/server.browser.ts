// What a browser bundle gets for @alahillah/data/server (the "browser" export condition): it fails
// as soon as it is imported, so the secret-key client can never run in a page. Imports nothing.
const message =
  "@alahillah/data/server is server-only: the secret key never reaches browser code (CLAUDE.md rule 5)";

export const SERVER_USER_AGENT = "";

export function createServerClient(): never {
  throw new Error(message);
}

export function createServerRpc(): never {
  throw new Error(message);
}

export function createServerStorage(): never {
  throw new Error(message);
}

throw new Error(message);
