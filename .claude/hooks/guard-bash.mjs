// PreToolUse guard for Bash commands. Blocks dangerous or rule-breaking commands
// that permission patterns alone can miss (pipes, subshells, flags in odd places).
import { execFileSync } from "node:child_process";
import { decide, projectRoot, readHookInput } from "./lib.mjs";

const input = await readHookInput();
const command = String(input.tool_input?.command ?? "");
if (!command) process.exit(0);

// Branch of the checkout the command runs in. That is input.cwd, which can be a git worktree
// on a different branch from the project root (CLAUDE_PROJECT_DIR points at the main checkout).
function currentBranch() {
  try {
    return execFileSync("git", ["symbolic-ref", "--short", "HEAD"], {
      cwd: input.cwd || projectRoot(input),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

// Secrets: .env / .dev.vars files (except *.example) must never be touched from the shell.
const secretRefs = [
  ...command.matchAll(/(?:^|[\s'"=/<>])(\.env|\.dev\.vars)(\.[\w.-]+)?(?=$|[\s'"|;&)<>])/g),
];
if (secretRefs.some((ref) => !(ref[2] ?? "").endsWith(".example"))) {
  decide(
    "deny",
    "This command references a secret file (.env / .dev.vars). Claude must never read, print, copy or edit secrets. Ask the user to do it.",
  );
}

// Remote scripts piped into a shell.
if (/\b(curl|wget)\b[^|]*\|\s*(ba|z)?sh\b/.test(command)) {
  decide(
    "deny",
    "Piping a remote script into a shell is not allowed. Download, review, then run it only with the user's approval.",
  );
}

// Skipping git hooks.
if (/\bgit\b.*\s--no-verify\b/.test(command) || /\bgit\s+commit\b.*\s-n\b/.test(command)) {
  decide("deny", "Skipping git hooks (--no-verify) is not allowed. Fix the failing check instead.");
}

// Force pushes and pushes to main.
if (/\bgit\s+push\b/.test(command)) {
  if (/\s(--force|--force-with-lease|-f)\b/.test(command)) {
    decide("deny", "Force-pushing is not allowed.");
  }
  if (/\b(main|master)\b/.test(command)) {
    decide(
      "deny",
      "Pushing to main is not allowed. Push a feature branch and open a pull request.",
    );
  }
}

// Committing directly on main.
if (/\bgit\s+commit\b/.test(command)) {
  const branch = currentBranch();
  if (branch === "main" || branch === "master") {
    decide(
      "deny",
      `You are on "${branch}". Create a feature branch first (<developer>/<prompt-id>, e.g. may/p0-01).`,
    );
  }
}

// Destructive deletes of important paths.
if (/\brm\s+(-[a-zA-Z]*r[a-zA-Z]*|--recursive)\b/.test(command)) {
  const critical =
    /(\s|^)(\/|~|\$HOME|\.|\.\.|\.git|supabase(\/migrations)?|sites|templates|docs|apps|packages)\/?(\s|$)/;
  const args = command.replace(/^.*?\brm\s+/, " ");
  if (critical.test(args)) {
    decide(
      "deny",
      "Recursive delete of a critical path (repo root, .git, apps, packages, docs, sites, templates, supabase) is not allowed.",
    );
  }
}

// Database safety.
if (/disable\s+row\s+level\s+security/i.test(command)) {
  decide("deny", "Disabling row-level security is never allowed. Fix the policy instead.");
}
if (/\bsupabase\b.*\bdb\s+reset\b.*--linked/.test(command)) {
  decide("deny", "Resetting a linked (remote) Supabase database is not allowed.");
}
if (/\bdrop\s+(table|schema|database)\b/i.test(command)) {
  decide(
    "ask",
    "This command drops database objects. Confirm it targets a local/test database only.",
  );
}

// Deployments and remote changes are performed by CI, not from a laptop session.
if (/\bwrangler\s+(deploy|publish|versions\s+deploy|rollback)\b/.test(command)) {
  decide(
    "ask",
    "Deploying Workers is done by GitHub Actions. Confirm you really want a manual deploy.",
  );
}
if (/\bsupabase\s+db\s+push\b/.test(command)) {
  decide(
    "ask",
    "Migrations reach Supabase through the `migrate` workflow. Confirm a manual push (dev project only).",
  );
}

// Dependencies must be pinned and added to the pnpm catalog.
if (/\bpnpm\s+(add|install|i)\s+(?!--frozen-lockfile)[^-\s]/.test(command)) {
  decide(
    "ask",
    "Adding a dependency: first check its latest version, maintenance and license, and record why (docs/research). " +
      'Add the version to the catalog in pnpm-workspace.yaml and reference it as "catalog:" in package.json.',
  );
}

process.exit(0);
