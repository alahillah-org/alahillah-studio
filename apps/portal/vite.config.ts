import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { portalHeaders, type PublicEnv } from "./headers.ts";
import { shellCache } from "./shell-cache.ts";

// Every VITE_* value is compiled into public JavaScript. The portal may only ever hold public
// URLs and the Supabase publishable key (the names in .env.example), so the build fails on any
// other VITE_* variable, on a key that is not a publishable key, and on anything secret-looking
// (CLAUDE.md rule 5; P0-05 acceptance criterion 5). `pnpm check:bundle` scans the output too.
const ALLOWED = new Set(["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY", "VITE_API_URL"]);
// eyJ: a JWT such as a legacy service_role key, whose role name is base64 and never appears.
const SECRET_LIKE = /sb_secret_|service_role|github_pat_|\bgh[pousr]_|PRIVATE KEY|\beyJ/i;

export function publicEnvProblems(env: Record<string, string>): string[] {
  const problems: string[] = [];
  for (const [name, value] of Object.entries(env)) {
    if (!ALLOWED.has(name)) problems.push(`${name} is not an allowed public variable`);
    else if (SECRET_LIKE.test(value)) problems.push(`${name} looks secret`);
  }
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (key && !key.startsWith("sb_publishable_")) {
    problems.push("VITE_SUPABASE_PUBLISHABLE_KEY is not a publishable key");
  }
  return problems;
}

/** The values the CSP names, or null for a build without a Supabase project (validate's). */
export function headerEnv(env: Record<string, string>): PublicEnv | null {
  const supabaseUrl = env.VITE_SUPABASE_URL;
  return supabaseUrl ? { supabaseUrl } : null;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "VITE_");
  const problems = publicEnvProblems(env);
  if (problems.length > 0) {
    throw new Error(`Refusing to build the public portal: ${problems.join("; ")}.`);
  }
  return { plugins: [react(), tailwindcss(), shellCache(), portalHeaders(headerEnv(env))] };
});
