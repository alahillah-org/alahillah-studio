// SessionStart hook: prints a short status block that Claude Code adds to context.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { projectRoot, readHookInput } from "./lib.mjs";

const input = await readHookInput().catch(() => ({}));
const root = projectRoot(input);

function git(args) {
  try {
    return execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

const lines = ["## Al Ahillah Studio: session status"];

const branch = git(["symbolic-ref", "--short", "HEAD"]) || "(no commits yet)";
const changes = git(["status", "--porcelain"]).split("\n").filter(Boolean).length;
lines.push(`- Git branch: ${branch} (${changes} uncommitted change${changes === 1 ? "" : "s"})`);
if (branch === "main" || branch === "master") {
  lines.push(
    "- WARNING: you are on main. Create a feature branch (<developer>/<prompt-id>, e.g. may/p0-01) before editing code.",
  );
}

const wantedNode = existsSync(path.join(root, ".nvmrc"))
  ? readFileSync(path.join(root, ".nvmrc"), "utf8").trim()
  : "";
const actualNode = process.versions.node;
lines.push(
  `- Node: ${actualNode}${wantedNode && actualNode !== wantedNode ? ` (expected ${wantedNode}; run \`nvm use\`)` : ""}`,
);

const promptsIndex = path.join(root, "docs", "prompts", "README.md");
if (existsSync(promptsIndex)) {
  const inProgress = readFileSync(promptsIndex, "utf8")
    .split("\n")
    .filter((line) => line.includes("🟨"))
    .map((line) =>
      line
        .split("|")
        .map((cell) => cell.trim())
        .filter(Boolean)
        .slice(0, 2)
        .join(" "),
    );
  lines.push(`- Prompts in progress: ${inProgress.length > 0 ? inProgress.join("; ") : "none"}`);
}

lines.push(
  "- Workflow: research → plan (wait for approval) → implement in small steps → `pnpm verify` → review agents → update docs. See CLAUDE.md.",
);

process.stdout.write(`${lines.join("\n")}\n`);
