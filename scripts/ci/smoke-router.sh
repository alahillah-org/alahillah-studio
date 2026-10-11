#!/usr/bin/env bash
# Smoke test of a freshly deployed router Worker (deploy-router.yml):
#   scripts/ci/smoke-router.sh https://alahillah-router-dev.alahillah-dev.workers.dev
# The router answers 200 when the host has a site pointer (spike-demo-gate uses one) and its own
# bilingual 404 when it has none. Cloudflare's own "nothing here" page is also a 404, so the check
# requires headers only the router sends: a CSP with frame-ancestors 'none', HSTS and nosniff.
set -euo pipefail

base="${1:?usage: smoke-router.sh <base url>}"
[[ $base =~ ^https://[a-z0-9.-]+$ ]] || { echo "smoke-router.sh: unexpected base url" >&2; exit 1; }

# A new workers.dev name or Custom Domain can take a few seconds to answer.
for attempt in $(seq 1 30); do
  headers=$(curl -sS -o /dev/null -D - "$base/en/" || true)
  status=$(head -n 1 <<<"$headers" | awk '{print $2}')
  echo "attempt $attempt: GET $base/en/ -> ${status:-no answer}"
  if [[ $status == 200 || $status == 404 ]] &&
    grep -qi "^content-security-policy: .*frame-ancestors 'none'" <<<"$headers" &&
    grep -qi '^strict-transport-security: max-age=' <<<"$headers" &&
    grep -qi '^x-content-type-options: nosniff' <<<"$headers"; then
    exit 0
  fi
  sleep 2
done
echo "::error::the router did not answer with its headers"
exit 1
