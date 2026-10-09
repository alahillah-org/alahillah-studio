// @alahillah/data: Supabase client factories, generated database types, typed repositories and the
// Zod schemas that mirror the database checks. Browser-safe: the secret-key client lives in the
// separate entry @alahillah/data/server (server-only).
export { createBrowserClient, type BrowserClientOptions, type DataClient } from "./client.ts";
export type { Database, Json, Tables, TablesInsert, TablesUpdate } from "./database.types.ts";
export { DataError, NotFoundError } from "./errors.ts";
export * from "./schemas.ts";
export { codePoints, hasFormatChars, isPlainText, trimText } from "./text.ts";
export { nextStatuses, REQUEST_TYPE_MODULE, requestTransitions } from "./transitions.ts";
export { REQUEST_REFERENCE_CODES, requestReference } from "./reference.ts";
export * from "./repositories/services.ts";
export * from "./repositories/photos.ts";
export * from "./repositories/requests.ts";
