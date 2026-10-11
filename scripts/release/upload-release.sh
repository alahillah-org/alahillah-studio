#!/usr/bin/env bash
# Uploads a site export to R2 as a new, write-once release (P0-03 spike; P1-11 release workflows).
#
#   upload-release.sh <out-dir> <slug> <release-id> <note>
#
# Environment: R2_ACCOUNT_ID, R2_BUCKET, AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY (an R2 token
# with Object Read & Write on that one bucket); RELEASE_KIND (demo|production|catalog_update);
# DEFAULT_LOCALE (en|ar, default en) is recorded in the marker so a rollback restores it. Uses the
# aws-cli preinstalled on GitHub's Ubuntu runners (docs/research/2026-10-01-P0-03-*.md section 4).
# With DRY_RUN=1 nothing is sent: the marker that would be written is printed instead.
#
# The marker lists every file with its size and SHA-256 (manifest.ts), so rollback can prove that
# the router serves the release byte for byte.
#
# A release folder is never overwritten:
#   1. the release id is unique per run and validated (same patterns as the router);
#   2. the release prefix must be empty before anything is uploaded;
#   3. after the upload, keys and sizes must match the export exactly;
#   4. only then is the completion marker written, with If-None-Match: * so an existing marker
#      fails the run. Rollback refuses a release that has no marker.
set -euo pipefail

die() {
  echo "::error::$*" >&2
  exit 1
}

[[ $# -eq 4 ]] || die "usage: upload-release.sh <out-dir> <slug> <release-id> <note>"
OUT=$1 SLUG=$2 RELEASE=$3 NOTE=$4
[[ -d $OUT ]] || die "$OUT is not a directory"
# A symbolic link could upload a file from outside the export (for example the runner's secrets).
[[ -z $(find "$OUT" -type l -print -quit) ]] || die "$OUT contains symbolic links"
[[ $SLUG =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]] || die "invalid slug"
[[ $RELEASE =~ ^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$ ]] || die "invalid release id"
DEFAULT_LOCALE=${DEFAULT_LOCALE:-en}
[[ $DEFAULT_LOCALE =~ ^(en|ar)$ ]] || die "invalid default locale"
[[ ${RELEASE_KIND:-} =~ ^(demo|production|catalog_update)$ ]] || die "invalid release kind"
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
if [[ ${DRY_RUN:-} != 1 ]]; then
  : "${R2_ACCOUNT_ID:?}" "${R2_BUCKET:?}" "${AWS_ACCESS_KEY_ID:?}" "${AWS_SECRET_ACCESS_KEY:?}"
fi

export AWS_DEFAULT_REGION=auto
export AWS_ENDPOINT_URL_S3="https://${R2_ACCOUNT_ID:-dry-run}.r2.cloudflarestorage.com"
# R2 supports the newer default checksums, but only send them when an operation requires them.
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required
export AWS_RESPONSE_CHECKSUM_VALIDATION=when_required

PREFIX="sites/$SLUG/$RELEASE"
MARKER="sites/$SLUG/.releases/$RELEASE.json"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
# Portable (GNU and BSD tools), so the script also runs in tests on a laptop.
millis() { node -e 'process.stdout.write(String(Date.now()))'; }
list_local() {
  (cd "$OUT" && find . -type f | sed 's#^\./##' | while IFS= read -r file; do
    printf '%s\t%s\n' "$file" "$(wc -c <"$file" | tr -d ' ')"
  done) | LC_ALL=C sort
}

marker_json() {
  jq -n --arg slug "$SLUG" --arg release "$RELEASE" --arg kind "$RELEASE_KIND" --arg note "$NOTE" \
    --arg locale "$DEFAULT_LOCALE" --arg sha "${GITHUB_SHA:-local}" --arg run "${GITHUB_RUN_ID:-local}" \
    --arg actor "${GITHUB_ACTOR:-unknown}" --argjson files "$1" --argjson bytes "$2" \
    --slurpfile manifest "$WORK/manifest.json" \
    '{slug: $slug, release: $release, kind: $kind, defaultLocale: $locale, note: $note, sha: $sha,
      run: $run, actor: $actor, files: $files, bytes: $bytes, manifest: $manifest[0],
      uploadedAt: (now | todate)}'
}

# 0. The manifest: path, size and SHA-256 of every file (refuses symbolic links again).
node "$HERE/manifest.ts" "$OUT" >"$WORK/manifest.json"

if [[ ${DRY_RUN:-} == 1 ]]; then
  list_local >"$WORK/local.tsv"
  files=$(wc -l <"$WORK/local.tsv" | tr -d ' ')
  bytes=$(awk -F'\t' '{ total += $2 } END { print total + 0 }' "$WORK/local.tsv")
  echo "Dry run: would upload $files files ($bytes bytes) to $PREFIX/ and write $MARKER:"
  marker_json "$files" "$bytes"
  exit 0
fi

# 1. The release prefix must be empty.
first=$(aws s3api list-objects-v2 --bucket "$R2_BUCKET" --prefix "$PREFIX/" \
  --max-items 1 --query 'Contents[0].Key' --output text)
[[ $first == "None" ]] || die "$PREFIX/ already has objects; refusing to overwrite a release"

# 2. Upload everything in one aws-cli process (parallel transfers). The router sets content
#    types from the file extension, so the types aws-cli guesses are only a fallback.
aws configure set default.s3.max_concurrent_requests 32
t0=$(millis)
aws s3 cp "$OUT" "s3://$R2_BUCKET/$PREFIX/" --recursive --only-show-errors --no-follow-symlinks
upload_ms=$(($(millis) - t0))

# 3. Same keys and sizes as the export.
list_local >"$WORK/local.tsv"
aws s3api list-objects-v2 --bucket "$R2_BUCKET" --prefix "$PREFIX/" \
  --query 'Contents[].[Key,Size]' --output text |
  sed "s#^$PREFIX/##" | LC_ALL=C sort >"$WORK/remote.tsv"
diff -u "$WORK/local.tsv" "$WORK/remote.tsv" || die "the uploaded objects differ from the export"
files=$(wc -l <"$WORK/local.tsv" | tr -d ' ')
bytes=$(awk -F'\t' '{ total += $2 } END { print total + 0 }' "$WORK/local.tsv")

# 4. Completion marker, outside the served prefix (the router never serves dot folders).
marker_json "$files" "$bytes" >"$WORK/marker.json"
aws s3api put-object --bucket "$R2_BUCKET" --key "$MARKER" --body "$WORK/marker.json" \
  --content-type application/json --if-none-match '*' >/dev/null ||
  die "could not write $MARKER (it may already exist)"

echo "Uploaded $files files ($bytes bytes) to $PREFIX/ in ${upload_ms} ms."
if [[ -n ${GITHUB_OUTPUT:-} ]]; then
  {
    echo "files=$files"
    echo "bytes=$bytes"
    echo "upload_ms=$upload_ms"
  } >>"$GITHUB_OUTPUT"
fi
