#!/usr/bin/env node
// Runs a command with the local stack's public Supabase settings (URL and publishable key only):
//   node scripts/with-local-supabase.mjs pnpm studio
import { spawn } from "node:child_process";
import { publicEnv } from "./local-supabase.mjs";

const [command, ...args] = process.argv.slice(2);
if (!command) {
  console.error("usage: node scripts/with-local-supabase.mjs <command> [args…]");
  process.exit(2);
}
const child = spawn(command, args, { stdio: "inherit", env: { ...process.env, ...publicEnv() } });
child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 1)));
