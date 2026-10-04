#!/usr/bin/env bash
# Path gate for CI jobs that only need to run when certain files change:
#   scripts/ci/affected.sh '<extended regex of repository paths>'
# Prints `run=true` or `run=false` (append it to $GITHUB_OUTPUT).
#
# The workflow still runs on every pull request, so its check always reports. A workflow-level
# `paths:` filter would leave a required check pending forever (docs/research/
# 2026-10-04-P1-01-ci-and-tests.md section 3). On a pull request the checkout is the merge commit,
# so its diff against the first parent (the base branch) is exactly the pull request's change; it
# needs `fetch-depth: 2`. Every other event (push to main, manual run) runs. Fails open: when git
# can't tell, or the checkout isn't a merge commit, the job runs.
set -euo pipefail

pattern="${1:?usage: affected.sh <regex>}"

# A broken pattern must fail the job, not skip it: [[ =~ ]] returns 2 for an invalid regex.
status=0
[[ "" =~ $pattern ]] || status=$?
if ((status > 1)); then
  echo "affected.sh: invalid pattern: $pattern" >&2
  exit 2
fi

run=true
if [[ "${GITHUB_EVENT_NAME:-}" == "pull_request" ]] && git rev-parse --quiet --verify 'HEAD^2' >/dev/null 2>&1; then
  # -z: names are NUL-separated and never quoted. Without it git quotes names with non-ASCII
  # (e.g. Arabic) characters, quotes, backslashes or tabs, and those never match the pattern.
  # --no-renames: a rename would list only the new path, so moving a migration out of supabase/
  # would skip db-tests.
  list=$(mktemp)
  trap 'rm -f "$list"' EXIT
  if git diff -z --no-renames --name-only 'HEAD^1' HEAD >"$list" 2>/dev/null; then
    run=false
    while IFS= read -r -d '' file; do
      if [[ $file =~ $pattern ]]; then
        run=true
        break
      fi
    done <"$list"
  fi
fi
echo "run=$run"
