// Bundled by bundle-guard.test.ts: code that (wrongly, in a browser) imports the server entry.
import { createServerClient } from "@alahillah/data/server";

export const factory = createServerClient;
