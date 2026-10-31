// Build-time guard for the public settings of a Vite app. Every VITE_* value is compiled into
// public JavaScript, so an app may only hold the names it allows (public URLs and the Supabase
// publishable key), and never anything that looks secret (CLAUDE.md rule 5).
//
// The marketplace apps use this module (M1-01). The portal keeps its own copy in its
// vite.config.ts until a later change moves it here without changing the portal's behaviour
// (docs/research/2026-10-31-M1-01-foundation.md section 2).

// eyJ: a JWT such as a legacy service_role key, whose role name is base64 and never appears.
const SECRET_LIKE = /sb_secret_|service_role|github_pat_|\bgh[pousr]_|PRIVATE KEY|\beyJ/i;

/** The problems with an app's VITE_* values, empty when the build may go ahead. */
export function publicEnvProblems(
  env: Record<string, string>,
  allowed: ReadonlySet<string>,
): string[] {
  const problems: string[] = [];
  for (const [name, value] of Object.entries(env)) {
    if (!allowed.has(name)) problems.push(`${name} is not an allowed public variable`);
    else if (SECRET_LIKE.test(value)) problems.push(`${name} looks secret`);
  }
  const key = env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  if (key && !key.startsWith("sb_publishable_")) {
    problems.push("VITE_SUPABASE_PUBLISHABLE_KEY is not a publishable key");
  }
  return problems;
}

/** Throws with every problem listed, so a misconfigured build stops before it emits anything. */
export function assertPublicEnv(
  app: string,
  env: Record<string, string>,
  allowed: ReadonlySet<string>,
): void {
  const problems = publicEnvProblems(env, allowed);
  if (problems.length > 0) {
    throw new Error(`Refusing to build ${app}: ${problems.join("; ")}.`);
  }
}
