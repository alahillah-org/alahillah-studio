// The local Supabase stack (`pnpm db:start`): its URL and keys from `supabase status`. Local only:
// these are the CLI's well-known development keys, refused for anything but 127.0.0.1. The secret
// key is for test setup scripts only, never the studio or a browser (CLAUDE.md rule 5).
import { execFileSync } from "node:child_process";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

export function localStack() {
  const output = execFileSync(
    path.join(ROOT, "node_modules", ".bin", "supabase"),
    ["status", "-o", "json"],
    {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    },
  );
  const status = JSON.parse(output.slice(output.indexOf("{"), output.lastIndexOf("}") + 1));
  const url = status.API_URL;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(url ?? "")) {
    throw new Error(`Not the local stack: ${url}. Start it with pnpm db:start.`);
  }
  // Mailpit catches the stack's emails (sign-in codes); the portal e2e reads codes from it.
  const mailpitUrl = /^http:\/\/127\.0\.0\.1:\d+$/.test(status.MAILPIT_URL ?? "")
    ? status.MAILPIT_URL
    : null;
  return { url, publishableKey: status.PUBLISHABLE_KEY, secretKey: status.SECRET_KEY, mailpitUrl };
}

/** The public part only: what the studio and the browser may see. */
export function publicEnv() {
  const { url, publishableKey } = localStack();
  return { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey };
}
