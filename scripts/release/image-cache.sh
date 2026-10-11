#!/usr/bin/env bash
# Shares the renderer's image-variant cache through R2 (plan §18.2 step 2; P1-10 cache layout:
# <cache>/<spec>/<sha256 of the original>/, meta.json written last, og/<fx>-<fy>.jpg previews).
#
#   image-cache.sh pull <cache-dir> <hashes-file>   before the build: the folders of these originals
#   image-cache.sh push <cache-dir>                 after the build: folders and previews R2 lacks
#
# R2 keys: image-cache/<spec>/<sha256>/<file>. Each account has its own bucket, so demo builds
# (branch code) never write the cache that production builds read (ADR-0012). Nothing pulled is
# trusted: the renderer re-checks every file against meta.json and rebuilds a folder that fails.
# On push a folder's meta.json goes last and only if R2 has none (If-None-Match: *), and previews
# are write-once too, so a cached folder is never overwritten.
#
# Environment: R2_ACCOUNT_ID, R2_BUCKET, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY.
set -euo pipefail

die() {
  echo "::error::$*" >&2
  exit 1
}

[[ $# -ge 2 ]] || die "usage: image-cache.sh pull <cache-dir> <hashes-file> | push <cache-dir>"
MODE=$1 CACHE=$2
: "${R2_ACCOUNT_ID:?}" "${R2_BUCKET:?}" "${AWS_ACCESS_KEY_ID:?}" "${AWS_SECRET_ACCESS_KEY:?}"
export AWS_DEFAULT_REGION=auto
export AWS_ENDPOINT_URL_S3="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required
export AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
ROOT=image-cache
SPEC_RE='^v[0-9]{1,3}$'
SHA_RE='^[0-9a-f]{64}$'

# put-object that never overwrites; "already there" is fine, any other failure is not.
put_once() {
  local key=$1 file=$2 type=$3 err
  if ! err=$(aws s3api put-object --bucket "$R2_BUCKET" --key "$key" --body "$file" \
    --content-type "$type" --if-none-match '*' 2>&1 >/dev/null); then
    [[ $err == *PreconditionFailed* || $err == *"(412)"* ]] || die "could not write $key: $err"
  fi
}

case $MODE in
pull)
  [[ $# -eq 3 && -f $3 ]] || die "usage: image-cache.sh pull <cache-dir> <hashes-file>"
  mkdir -p "$CACHE"
  specs=$(aws s3api list-objects-v2 --bucket "$R2_BUCKET" --prefix "$ROOT/" --delimiter / \
    --query 'CommonPrefixes[].Prefix' --output text)
  pulled=0
  while IFS= read -r sha; do
    [[ -z $sha ]] && continue
    [[ $sha =~ $SHA_RE ]] || die "invalid hash in $3"
    for prefix in $specs; do
      [[ $prefix == None ]] && continue
      spec=${prefix#"$ROOT/"}
      spec=${spec%/}
      [[ $spec =~ $SPEC_RE ]] || continue
      aws s3 cp "s3://$R2_BUCKET/$ROOT/$spec/$sha/" "$CACHE/$spec/$sha/" --recursive --only-show-errors
      [[ -f $CACHE/$spec/$sha/meta.json ]] && pulled=$((pulled + 1))
    done
  done <"$3"
  echo "Pulled $pulled cached photo folders."
  ;;
push)
  [[ $# -eq 2 ]] || die "usage: image-cache.sh push <cache-dir>"
  [[ -d $CACHE ]] || {
    echo "No image cache to push."
    exit 0
  }
  [[ -z $(find "$CACHE" -type l -print -quit) ]] || die "$CACHE contains symbolic links"
  pushed=0
  for folder in "$CACHE"/*/*/; do
    [[ -d $folder ]] || continue
    folder=${folder%/}
    sha=$(basename "$folder")
    spec=$(basename "$(dirname "$folder")")
    # Half-built folders (.tmp-*) and anything else are skipped; only finished folders are shared.
    [[ $spec =~ $SPEC_RE && $sha =~ $SHA_RE && -f $folder/meta.json ]] || continue
    prefix="$ROOT/$spec/$sha"
    if ! aws s3api head-object --bucket "$R2_BUCKET" --key "$prefix/meta.json" >/dev/null 2>&1; then
      aws s3 cp "$folder/" "s3://$R2_BUCKET/$prefix/" --recursive --only-show-errors \
        --exclude meta.json --exclude 'og/*'
      pushed=$((pushed + 1))
    fi
    if [[ -d $folder/og ]]; then
      for preview in "$folder"/og/*.jpg; do
        [[ -f $preview ]] || continue
        name=$(basename "$preview")
        [[ $name =~ ^[0-9]{1,4}-[0-9]{1,4}\.jpg$ ]] || continue
        put_once "$prefix/og/$name" "$preview" image/jpeg
      done
    fi
    # Last: the folder only counts once its meta.json exists.
    put_once "$prefix/meta.json" "$folder/meta.json" application/json
  done
  echo "Pushed $pushed new photo folders."
  ;;
*) die "unknown mode $MODE" ;;
esac
