#!/usr/bin/env bash
# Smoke test of a freshly deployed api Worker (deploy-api.yml):
#   scripts/ci/smoke-api.sh https://alahillah-api-dev.alahillah-dev.workers.dev
# Checks that /health answers with the API's security headers, and that a form preflight from an
# origin no site registered is refused without CORS headers (never `*`). Sends no form data.
set -euo pipefail

base="${1:?usage: smoke-api.sh <base url>}"
[[ $base =~ ^https://[a-z0-9.-]+$ ]] || { echo "smoke-api.sh: unexpected base url" >&2; exit 1; }

# A new workers.dev name or Custom Domain can take a few seconds to answer.
for attempt in $(seq 1 30); do
  body=$(curl -sS "$base/health" || true)
  echo "attempt $attempt: $body"
  [[ $body == '{"ok":true}' ]] && break
  if ((attempt == 30)); then
    echo "::error::the api Worker did not answer /health"
    exit 1
  fi
  sleep 2
done

headers=$(curl -sS -D - -o /dev/null "$base/health")
grep -qi "^content-security-policy: default-src 'none'" <<<"$headers" ||
  { echo "::error::/health has no API security headers"; exit 1; }

# The preflight looks the origin up in the database. Right after a merge the Worker can be live
# before `migrate` has applied its database functions (they follow main separately), so a 5xx is
# retried for up to 5 minutes; anything else must be a 403.
for attempt in $(seq 1 30); do
  preflight=$(curl -sS -D - -o /dev/null -X OPTIONS \
    -H "Origin: https://smoke-test.invalid" \
    -H "Access-Control-Request-Method: POST" \
    "$base/v1/forms/enquiry")
  status=$(head -n 1 <<<"$preflight" | awk '{print $2}')
  echo "preflight attempt $attempt: $status"
  [[ $status == 5* && $attempt -lt 30 ]] || break
  sleep 10
done
[[ $status == 403 ]] || { echo "::error::an unknown origin's preflight answered $status, expected 403"; exit 1; }
if grep -qi '^access-control-allow-origin:' <<<"$preflight"; then
  echo "::error::an unknown origin got a CORS header"
  exit 1
fi
echo "smoke test passed"
