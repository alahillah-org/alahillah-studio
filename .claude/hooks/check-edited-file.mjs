// PostToolUse hook for Edit / Write: formats the file with Prettier, then lints
// JS/TS files with ESLint (including the RTL physical-class rule). Lint errors
// are sent back to Claude (exit code 2) so they are fixed immediately.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { readHookInput, resolvePaths } from "./lib.mjs";

const input = await readHookInput();
const filePath = input.tool_input?.file_path;
if (!filePath) process.exit(0);

const { root, abs, rel } = resolvePaths(input, filePath);
if (rel.startsWith("..") || !existsSync(abs)) process.exit(0);
if (/(^|\/)(node_modules|\.next|out|dist|\.turbo|\.wrangler)\//.test(rel)) process.exit(0);

const ext = path.extname(abs);
const bin = (name) => path.join(root, "node_modules", ".bin", name);
const problems = [];

// Site and template design files must stay valid JSON.
if (ext === ".json" && /^(sites|templates)\//.test(rel)) {
  try {
    JSON.parse(readFileSync(abs, "utf8"));
  } catch (error) {
    problems.push(`${rel} is not valid JSON: ${error.message}`);
  }
  // Then the whole design it belongs to, through the engine's loader (P1-02). Read-only.
  const validator = path.join(root, "packages", "engine", "bin", "validate-designs.ts");
  if (problems.length === 0 && existsSync(validator)) {
    const result = spawnSync(process.execPath, [validator, abs], { cwd: root, encoding: "utf8" });
    if (result.status !== 0) {
      problems.push(
        `Design validation failed for ${rel}:\n${(result.stderr || result.stdout).trim()}`,
      );
    }
  }
}

const PRETTIER_EXTS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".json",
  ".css",
  ".md",
  ".yml",
  ".yaml",
  ".html",
]);
if (PRETTIER_EXTS.has(ext) && existsSync(bin("prettier")) && problems.length === 0) {
  spawnSync(bin("prettier"), ["--write", "--log-level", "warn", abs], {
    cwd: root,
    encoding: "utf8",
  });
}

const LINT_EXTS = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs"]);
if (LINT_EXTS.has(ext) && existsSync(bin("eslint"))) {
  const result = spawnSync(bin("eslint"), ["--no-warn-ignored", "--format", "stylish", abs], {
    cwd: root,
    encoding: "utf8",
  });
  if (result.status === 1) problems.push(`ESLint problems in ${rel}:\n${result.stdout.trim()}`);
}

if (problems.length > 0) {
  process.stderr.write(`${problems.join("\n\n")}\n\nFix these before continuing.\n`);
  process.exit(2);
}
process.exit(0);
