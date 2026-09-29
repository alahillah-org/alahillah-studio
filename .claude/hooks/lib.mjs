// Shared helpers for Claude Code hook scripts.
import path from "node:path";

export async function readHookInput() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return raw ? JSON.parse(raw) : {};
}

export function projectRoot(input) {
  return process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
}

/** Absolute and project-relative (POSIX-style) paths for a tool's file argument. */
export function resolvePaths(input, filePath) {
  const root = projectRoot(input);
  const abs = path.resolve(input.cwd || root, filePath);
  const rel = path.relative(root, abs).split(path.sep).join("/");
  return { root, abs, rel };
}

/** Ends the hook with a PreToolUse permission decision ("deny" | "ask" | "allow"). */
export function decide(decision, reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: decision,
        permissionDecisionReason: reason,
      },
    }),
  );
  process.exit(0);
}

/** True for .env / .dev.vars style secret files. Example files (*.example) are allowed. */
export function isSecretFileName(name) {
  if (name.endsWith(".example")) return false;
  return /^\.env(\..+)?$/.test(name) || /^\.dev\.vars(\..+)?$/.test(name);
}
