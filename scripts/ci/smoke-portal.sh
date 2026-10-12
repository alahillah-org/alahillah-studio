#!/usr/bin/env bash
# Smoke test of a freshly deployed portal (deploy-portal.yml):
#   scripts/ci/smoke-portal.sh https://alahillah-portal-dev.alahillah-dev.workers.dev https://<ref>.supabase.co
# Checks that the shell answers with the CSP for the right Supabase project, that a client route
# falls back to the app, that hashed files are immutable and the shell revalidates, and that the
# service worker is served as JavaScript (never the HTML fallback). Sends no sign-in request.
set -euo pipefail

base="${1:?usage: smoke-portal.sh <base url> <supabase url>}"
supabase="${2:?usage: smoke-portal.sh <base url> <supabase url>}"
[[ $base =~ ^https://[a-z0-9.-]+$ ]] || { echo "smoke-portal.sh: unexpected base url" >&2; exit 1; }
[[ $supabase =~ ^https://[a-z0-9]{20}\.supabase\.co$ ]] || { echo "smoke-portal.sh: unexpected supabase url" >&2; exit 1; }

fail() { echo "::error::$1"; exit 1; }

# A new workers.dev name or Custom Domain can take a few seconds to answer.
for attempt in $(seq 1 30); do
  status=$(curl -sS -o /dev/null -w '%{http_code}' "$base/" || true)
  echo "attempt $attempt: $status"
  [[ $status == 200 ]] && break
  ((attempt == 30)) && fail "the portal did not answer /"
  sleep 2
done

shell=$(curl -sS -D - -o /dev/null "$base/")
grep -qi "^content-security-policy: .*connect-src 'self' $supabase" <<<"$shell" ||
  fail "/ has no CSP naming $supabase"
grep -qi '127\.0\.0\.1' <<<"$shell" && fail "the CSP names the local stack"
grep -qi '^strict-transport-security: max-age=31536000' <<<"$shell" || fail "/ has no HSTS"
grep -qi '^x-robots-tag: noindex' <<<"$shell" || fail "/ has no noindex header"
grep -qi '^cache-control: .*must-revalidate' <<<"$shell" || fail "/ is not revalidated"

route=$(curl -sS -D - -o /dev/null "$base/requests/00000000-0000-4000-8000-000000000000")
head -n 1 <<<"$route" | grep -q ' 200' || fail "a client route did not fall back to the app"

worker=$(curl -sS -D - -o /dev/null "$base/sw.js")
grep -qi '^content-type: .*javascript' <<<"$worker" || fail "/sw.js is not served as JavaScript"

asset=$(curl -sS "$base/" | grep -o '/assets/index-[A-Za-z0-9_-]*\.js' | head -n 1)
[[ -n $asset ]] || fail "no hashed script in index.html"
cache=$(curl -sS -D - -o /dev/null "$base$asset" | grep -i '^cache-control:')
[[ $(wc -l <<<"$cache") -eq 1 ]] || fail "$asset has more than one Cache-Control header"
grep -qi 'max-age=31536000, immutable' <<<"$cache" || fail "$asset is not immutable"
echo "smoke test passed"
