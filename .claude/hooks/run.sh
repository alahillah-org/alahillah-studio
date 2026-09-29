#!/usr/bin/env bash
# Runs a Node.js hook script from .claude/hooks with a working `node`, even when
# Claude Code was started without nvm on PATH (for example from the desktop app).
#
# Guard hooks (protect-files, guard-bash) fail CLOSED: if Node cannot be found,
# the tool call is blocked with instructions, so safety checks are never skipped
# silently. Other hooks fail open.
set -u

HOOK_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$HOOK_DIR/../.." && pwd)"
SCRIPT="${1:-}"

case "$SCRIPT" in
  protect-files.mjs | guard-bash.mjs) FAIL_CLOSED=1 ;;
  *) FAIL_CLOSED=0 ;;
esac

find_node() {
  if command -v node >/dev/null 2>&1; then
    command -v node
    return 0
  fi
  local wanted
  wanted="$(tr -d '[:space:]' < "$PROJECT_DIR/.nvmrc" 2>/dev/null)"
  local nvm_dir="${NVM_DIR:-$HOME/.nvm}"
  local candidate
  for candidate in \
    "$nvm_dir/versions/node/v$wanted/bin/node" \
    "/opt/homebrew/bin/node" \
    "/usr/local/bin/node"; do
    if [ -x "$candidate" ]; then
      echo "$candidate"
      return 0
    fi
  done
  candidate="$(ls -d "$nvm_dir"/versions/node/v*/bin/node 2>/dev/null | sort -V | tail -1)"
  if [ -n "$candidate" ] && [ -x "$candidate" ]; then
    echo "$candidate"
    return 0
  fi
  return 1
}

if [ -z "$SCRIPT" ] || [ ! -f "$HOOK_DIR/$SCRIPT" ]; then
  echo "Hook script not found: .claude/hooks/$SCRIPT" >&2
  [ "$FAIL_CLOSED" = "1" ] && exit 2
  exit 0
fi

if ! NODE_BIN="$(find_node)"; then
  echo "Node.js not found, so the project safety hook '$SCRIPT' cannot run. Install Node $(cat "$PROJECT_DIR/.nvmrc" 2>/dev/null) with nvm (see README.md), then retry." >&2
  [ "$FAIL_CLOSED" = "1" ] && exit 2
  exit 0
fi

export PATH="$(dirname "$NODE_BIN"):$PATH"
exec "$NODE_BIN" "$HOOK_DIR/$SCRIPT"
