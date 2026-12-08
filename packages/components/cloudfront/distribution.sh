#!/bin/bash
# Prepare and check a CloudFront distribution config for the residency function.
# Run this file. Do not source it.
set -euo pipefail

dir=$(cd "$(dirname "$0")" && pwd)

# Managed cache policy CachingDisabled.
CACHING_DISABLED=4135ea2d-6df8-44a3-9df3-4b5a84be39ad

usage() {
  echo "Usage: distribution.sh prepare INPUT OUTPUT ARN ORIGIN_POLICY_ID OAC_ID" >&2
  echo "       distribution.sh check AFTER ARN ORIGIN_POLICY_ID OAC_ID [BEFORE]" >&2
  echo "       distribution.sh bucket-policy INPUT OUTPUT ACCOUNT DIST_ID BUCKET" >&2
  exit 1
}

# An empty file is what a failed get-distribution-config leaves behind. jq
# prints nothing and exits 0 for that file, so require a real config here.
require_config() {
  local f=$1
  local kind
  if [ ! -s "$f" ]; then
    echo "$f: no distribution config" >&2
    exit 1
  fi
  kind=$(jq -r '
    if (.DistributionConfig | type) != "object" then "config"
    elif ([
      .DistributionConfig.DefaultCacheBehavior,
      ((.DistributionConfig.CacheBehaviors.Items // []) | if type == "array" then .[] else empty end)
    ] | map(select(type == "object")) | length) == 0 then "behaviors"
    else "ok" end
  ' "$f" 2>/dev/null) || kind="config"
  if [ "$kind" = "behaviors" ]; then
    echo "$f: no cache behaviors" >&2
    exit 1
  fi
  if [ "$kind" != "ok" ]; then
    echo "$f: no distribution config" >&2
    exit 1
  fi
}

prepare() {
  local input=$1 output=$2 arn=$3 origin_policy=$4 oac=$5
  local websites
  require_config "$input"
  websites=$(jq -r '
    [(.DistributionConfig.Origins.Items // [])[]
      | select((.DomainName // "") | test("s3-website"; "i"))
      | .DomainName]
    | .[]
  ' "$input")
  if [ -n "$websites" ]; then
    echo "An origin is an S3 website endpoint:" >&2
    echo "$websites" >&2
    echo "Origin Access Control does not apply to a website endpoint. Move the origin to the S3 REST endpoint before changing the bucket. Do not turn on Block Public Access until that move is done." >&2
    exit 1
  fi
  if jq -e '
    [ .DistributionConfig.DefaultCacheBehavior, (.DistributionConfig.CacheBehaviors.Items // [])[] ]
    | map(select(any((.FunctionAssociations.Items // [])[]; .EventType == "viewer-request")))
    | length > 0
  ' "$input" >/dev/null; then
    echo "A behavior already has a viewer-request function. CloudFront allows one per behavior. Combine it with geoblock.js, then attach that combined function." >&2
    exit 1
  fi
  jq -r --arg originPolicy "$origin_policy" -f "$dir/warnings.jq" "$input" >&2
  jq --arg arn "$arn" --arg originPolicy "$origin_policy" --arg oac "$oac" --arg cachingDisabled "$CACHING_DISABLED" \
    -f "$dir/prepare.jq" "$input" > "$output"
}

check() {
  local after=$1 arn=$2 origin_policy=$3 oac=$4 before=${5:-}
  local errors
  local -a before_args=()
  require_config "$after"
  if [ -n "$before" ]; then
    require_config "$before"
    before_args=(--argjson hasBefore true --slurpfile before "$before")
  else
    before_args=(--argjson hasBefore false --argjson before null)
  fi
  errors=$(jq -r --arg arn "$arn" --arg originPolicy "$origin_policy" --arg oac "$oac" \
    --arg cachingDisabled "$CACHING_DISABLED" \
    "${before_args[@]}" -f "$dir/check.jq" "$after")
  if [ -n "$errors" ]; then
    echo "$errors" >&2
    exit 1
  fi
  echo "distribution check ok"
}

bucket_policy() {
  local input=$1 output=$2 account=$3 dist=$4 bucket=$5
  local sid="AllowCloudFrontServicePrincipalReadOnly-${dist}"
  jq --arg sid "$sid" --arg account "$account" --arg dist "$dist" --arg bucket "$bucket" \
    -f "$dir/bucket-policy.jq" "$input" > "$output"
}

cmd=${1:-}
shift || usage
case "$cmd" in
  prepare)
    [ "$#" -eq 5 ] || usage
    prepare "$@"
    ;;
  check)
    [ "$#" -eq 4 ] || [ "$#" -eq 5 ] || usage
    check "$@"
    ;;
  bucket-policy)
    [ "$#" -eq 5 ] || usage
    bucket_policy "$@"
    ;;
  *)
    usage
    ;;
esac
