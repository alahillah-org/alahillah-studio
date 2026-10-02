#!/usr/bin/env node
// Blocks commits that contain secret files or secret-looking values.
// Usage: node scripts/check-no-secrets.mjs <files...>   (lefthook pre-commit)
//        node scripts/check-no-secrets.mjs --all         (CI / pnpm verify: all tracked + new files)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
let files = args.filter((a) => !a.startsWith("--"));
if (args.includes("--all")) {
  files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean);
}

const SECRET_FILE = /(^|\/)(\.env(\.[\w.-]+)?|\.dev\.vars(\.[\w.-]+)?)$/;
const PATTERNS = [
  ["Supabase secret key", /\bsb_secret_[A-Za-z0-9_-]{20,}/],
  [
    "Supabase service_role JWT",
    /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*c2VydmljZV9yb2xl[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+/,
  ],
  ["Private key block", /-----BEGIN (RSA |EC |OPENSSH |)PRIVATE KEY-----/],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
  // Fine-grained personal access tokens (the P0-05 spike's fallback dispatch credential).
  ["GitHub fine-grained token", /\bgithub_pat_[A-Za-z0-9_]{22,}/],
  // GitHub App installation tokens in the stateless format (ghs_<app id>_<JWT>, from 2026-04-27).
  ["GitHub App installation token", /\bghs_[0-9]+_[A-Za-z0-9._-]{20,}/],
  ["Resend API key", /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}\b/],
  ["Stripe-style live key", /\b(sk|rk)_live_[A-Za-z0-9]{16,}\b/],
];

const problems = [];
for (const file of files) {
  const name = file.split(path.sep).join("/");
  if (SECRET_FILE.test(name) && !name.endsWith(".example")) {
    problems.push(`${name}: secret file must never be committed`);
    continue;
  }
  if (!existsSync(file) || statSync(file).isDirectory()) continue;
  if (statSync(file).size > 2_000_000) continue;
  if (/\.(png|jpe?g|webp|avif|gif|ico|woff2?|ttf|pdf|zip)$/i.test(name)) continue;
  const text = readFileSync(file, "utf8");
  for (const [label, pattern] of PATTERNS) {
    if (pattern.test(text)) problems.push(`${name}: looks like a ${label}`);
  }
}

if (problems.length > 0) {
  console.error("Secret check failed:\n  " + problems.join("\n  "));
  console.error(
    "\nRemove the secret, rotate it if it was ever committed, and use environment secrets instead.",
  );
  process.exit(1);
}
