#!/bin/sh
# Runs a command with the project's Node.js (and corepack's pnpm) on PATH.
#
# Git hooks run from GUI apps, editors and non-interactive shells don't load
# ~/.zshrc, so nvm-managed `node` and `pnpm` are missing there. This wrapper
# finds Node the same way .claude/hooks/run.sh does, then runs the command.
#
# Usage: sh scripts/with-node.sh pnpm exec prettier --check file.ts
set -eu

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if ! command -v node >/dev/null 2>&1; then
  WANTED="$(tr -d '[:space:]' < "$ROOT/.nvmrc" 2>/dev/null || true)"
  NVM="${NVM_DIR:-$HOME/.nvm}"
  for CANDIDATE in \
    "$NVM/versions/node/v$WANTED/bin/node" \
    /opt/homebrew/bin/node \
    /usr/local/bin/node; do
    if [ -x "$CANDIDATE" ]; then
      PATH="$(dirname "$CANDIDATE"):$PATH"
      break
    fi
  done
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js not found. Install it with nvm: 'nvm install' in $ROOT (see README.md)." >&2
  exit 127
fi

export PATH
exec "$@"
