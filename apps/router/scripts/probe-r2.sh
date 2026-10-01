#!/usr/bin/env bash
# One-time probes of R2 behaviour the docs leave open (P0-03). Prints Markdown for the job
# summary; the results go into the research note. Same environment as upload-release.sh.
#   1. Does a second PutObject with If-None-Match: * fail with 412 PreconditionFailed?
#   2. Can the bucket-scoped Object Read & Write token delete objects?
set -euo pipefail
: "${R2_ACCOUNT_ID:?}" "${R2_BUCKET:?}" "${AWS_ACCESS_KEY_ID:?}" "${AWS_SECRET_ACCESS_KEY:?}"
export AWS_DEFAULT_REGION=auto
export AWS_ENDPOINT_URL_S3="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required
export AWS_RESPONSE_CHECKSUM_VALIDATION=when_required

KEY="probes/${GITHUB_RUN_ID:-local}-${GITHUB_RUN_ATTEMPT:-1}/if-none-match.txt"
BODY=$(mktemp)
trap 'rm -f "$BODY"' EXIT
echo "probe" >"$BODY"

put() {
  aws s3api put-object --bucket "$R2_BUCKET" --key "$KEY" --body "$BODY" --if-none-match '*' 2>&1
}

echo "### R2 probes"
echo
if first=$(put); then echo "- First conditional put: succeeded"; else echo "- First conditional put: **failed**: \`${first//$'\n'/ }\`"; fi
if second=$(put); then
  echo "- Second conditional put on the same key: **succeeded (If-None-Match not enforced)**"
else
  echo "- Second conditional put on the same key: refused: \`${second//$'\n'/ }\`"
fi
if deleted=$(aws s3api delete-object --bucket "$R2_BUCKET" --key "$KEY" 2>&1); then
  echo "- Delete with the Object Read & Write token: **allowed**"
else
  echo "- Delete with the Object Read & Write token: refused: \`${deleted//$'\n'/ }\`"
fi
