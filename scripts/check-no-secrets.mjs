#!/usr/bin/env node
// Blocks commits that contain secret files or secret-looking values.
// Usage: node scripts/check-no-secrets.mjs --staged            (lefthook pre-commit: every added or
//                                                               changed file as staged, not as on disk)
//        node scripts/check-no-secrets.mjs --all               (CI / pnpm verify: all tracked + new files)
//        node scripts/check-no-secrets.mjs [--] <file|dir>...  (paths on disk, e.g. a build output)
// A path that doesn't exist, a file too large to scan and a run with nothing to scan all fail, so a
// missing build folder can't pass. The rules and their tests live in packages/config/secrets/.
import { execFileSync } from "node:child_process";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { findSecrets, isSecretFile } from "../packages/config/secrets/detect.ts";

const MAX_BYTES = 20_000_000;
const BINARY = /\.(png|jpe?g|webp|avif|gif|ico|woff2?|ttf|pdf|zip)$/i;

function usage(message) {
  console.error(`check-no-secrets: ${message}`);
  console.error("Usage: check-no-secrets.mjs --staged | --all | [--] <file|dir>...");
  process.exit(2);
}

// Only the two known flags are options: any other argument is a path, even one starting with "-".
let mode = "paths";
const paths = [];
let options = true;
for (const arg of process.argv.slice(2)) {
  if (options && arg === "--") options = false;
  else if (options && (arg === "--staged" || arg === "--all")) mode = arg.slice(2);
  else if (options && arg.startsWith("-")) usage(`unknown option ${arg}`);
  else paths.push(arg);
}
if (mode !== "paths" && paths.length > 0) usage(`--${mode} takes no paths`);
if (mode === "paths" && paths.length === 0) usage("no paths given");

const git = (args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 2 * MAX_BYTES });
// -z output: names are NUL-separated and never quoted (git quotes non-ASCII names otherwise).
const nulSeparated = (text) => text.split("\0").filter(Boolean);

const problems = [];
/** @type {{ name: string, size: () => number, read: () => string }[]} */
const files = [];

/** Adds a file on disk; `walk` scans a directory's files, otherwise directories are skipped. */
function addFromDisk(file, walk) {
  let stat;
  try {
    stat = lstatSync(file);
  } catch {
    problems.push(`${file}: listed but not found`);
    return;
  }
  if (stat.isDirectory()) {
    if (!walk) return; // a submodule in `git ls-files`
    for (const entry of readdirSync(file, { recursive: true, withFileTypes: true })) {
      if (entry.isFile() || entry.isSymbolicLink()) {
        addFromDisk(path.join(entry.parentPath, entry.name), false);
      }
    }
    return;
  }
  if (stat.isSymbolicLink()) {
    // Its target is scanned where it lives, but the name is still checked (a linked .env).
    files.push({ name: file, size: () => 0, read: () => "" });
    return;
  }
  if (!stat.isFile()) return;
  files.push({ name: file, size: () => stat.size, read: () => readFileSync(file, "utf8") });
}

if (mode === "staged") {
  // Each entry is ":<old mode> <new mode> <old sha> <new sha> <status>" then the path. The new sha is
  // the blob in the index, i.e. exactly what the commit will contain. --no-renames lists a moved
  // file under its new name.
  const entries = nulSeparated(
    git(["diff", "--cached", "--raw", "-z", "--no-abbrev", "--no-renames", "--diff-filter=ACMT"]),
  );
  for (let i = 0; i + 1 < entries.length; i += 2) {
    const [, fileMode, , sha] = entries[i].slice(1).split(" ");
    if (fileMode === "160000") continue; // a submodule commit, not a file
    files.push({
      name: entries[i + 1],
      size: () => Number(git(["cat-file", "-s", sha])),
      read: () => git(["cat-file", "blob", sha]),
    });
  }
} else if (mode === "all") {
  // Files deleted from the working tree but not yet from the index are gone, not missing.
  const deleted = new Set(nulSeparated(git(["ls-files", "-z", "--deleted"])));
  const listed = git(["ls-files", "-z", "--cached", "--others", "--exclude-standard"]);
  for (const file of nulSeparated(listed)) {
    if (!deleted.has(file)) addFromDisk(file, false);
  }
} else {
  for (const file of paths) addFromDisk(file, true);
}

// A commit that only deletes files stages nothing to scan.
if (files.length === 0 && mode !== "staged") problems.push("no files to scan");

for (const file of files) {
  const name = file.name.split(path.sep).join("/");
  if (isSecretFile(name)) {
    problems.push(`${name}: secret file must never be committed`);
    continue;
  }
  if (BINARY.test(name)) continue;
  if (file.size() > MAX_BYTES) {
    problems.push(`${name}: too large to scan (over ${MAX_BYTES / 1_000_000} MB)`);
    continue;
  }
  for (const label of findSecrets(file.read())) problems.push(`${name}: looks like a ${label}`);
}

if (problems.length > 0) {
  console.error("Secret check failed:\n  " + problems.join("\n  "));
  console.error(
    "\nRemove the secret, rotate it if it was ever committed, and use environment secrets instead.",
  );
  process.exit(1);
}
