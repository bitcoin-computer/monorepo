#!/bin/bash
# Prepare and check a CloudFront distribution config for the residency function.
# Run this file. Do not source it.
set -euo pipefail

dir=$(cd "$(dirname "$0")" && pwd)

# Managed cache policy CachingDisabled.
CACHING_DISABLED=4135ea2d-6df8-44a3-9df3-4b5a84be39ad

usage() {
  echo "Usage: distribution.sh prepare INPUT OUTPUT ARN ORIGIN_POLICY_ID OAC_ID ORIGIN_ID" >&2
  echo "       distribution.sh check AFTER ARN ORIGIN_POLICY_ID OAC_ID ORIGIN_ID BUCKET" >&2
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
  local input=$1 output=$2 arn=$3 origin_policy=$4 oac=$5 origin_id=$6
  local origin_kind
  rm -f "$output"
  require_config "$input"
  origin_kind=$(jq -r --arg originId "$origin_id" '
    ([.DistributionConfig.Origins.Items[]? | select(.Id == $originId)][0]) as $origin
    | if $origin == null then "missing"
      elif (($origin.DomainName // "") | test("s3-website"; "i")) then "website"
      elif $origin.S3OriginConfig == null then "not-s3"
      else "ok" end
  ' "$input")
  if [ "$origin_kind" = "website" ]; then
    echo "An origin is an S3 website endpoint:" >&2
    echo "$origin_id" >&2
    echo "Origin Access Control does not apply to a website endpoint. Move the origin to the S3 REST endpoint before changing the bucket. Do not turn on Block Public Access until that move is done." >&2
    exit 1
  fi
  if [ "$origin_kind" != "ok" ]; then
    echo "Origin $origin_id is not an S3 REST origin. Pass the site bucket origin id." >&2
    exit 1
  fi
  if jq -e --arg arn "$arn" '
    [ .DistributionConfig.DefaultCacheBehavior, (.DistributionConfig.CacheBehaviors.Items // [])[] ]
    | map(select(
        any((.FunctionAssociations.Items // [])[]; .EventType == "viewer-request" and .FunctionARN != $arn)
        or any((.LambdaFunctionAssociations.Items // [])[]; .EventType == "viewer-request")
      ))
    | length > 0
  ' "$input" >/dev/null; then
    echo "A behavior already has a viewer-request function or Lambda@Edge association. CloudFront allows one per behavior. Combine it with geoblock.js, then attach that combined function." >&2
    exit 1
  fi
  if jq -e --arg originPolicy "$origin_policy" '
    [ .DistributionConfig.DefaultCacheBehavior, (.DistributionConfig.CacheBehaviors.Items // [])[] ]
    | map(select((.OriginRequestPolicyId // "") != "" and .OriginRequestPolicyId != $originPolicy))
    | length > 0
  ' "$input" >/dev/null; then
    echo "A behavior has an origin request policy other than $origin_policy. That policy forwards only CloudFront-Viewer-Country and CloudFront-Viewer-Country-Region. Moving the behavior to it drops cookies, query strings, or CORS headers the behavior still needs. Add the two headers to the behavior's own origin request policy, or point the behavior at $origin_policy only if it forwards nothing else you need." >&2
    exit 1
  fi
  local legacy
  legacy=$(jq -r -f "$dir/warnings.jq" "$input")
  if [ -n "$legacy" ]; then
    printf '%s\n' "$legacy" >&2
    exit 1
  fi
  jq --arg arn "$arn" --arg originPolicy "$origin_policy" --arg oac "$oac" --arg originId "$origin_id" \
    --arg cachingDisabled "$CACHING_DISABLED" \
    -f "$dir/prepare.jq" "$input" > "$output"
}

check() {
  local after=$1 arn=$2 origin_policy=$3 oac=$4 origin_id=$5 bucket=$6
  local errors
  require_config "$after"
  errors=$(jq -r --arg arn "$arn" --arg originPolicy "$origin_policy" --arg oac "$oac" \
    --arg originId "$origin_id" --arg cachingDisabled "$CACHING_DISABLED" --arg bucket "$bucket" \
    -f "$dir/check.jq" "$after")
  if [ -n "$errors" ]; then
    echo "$errors" >&2
    exit 1
  fi
  echo "distribution check ok"
}

bucket_policy() {
  local input=$1 output=$2 account=$3 dist=$4 bucket=$5
  local sid="AllowCloudFrontServicePrincipalReadOnly-${dist}"
  rm -f "$output"
  jq --arg sid "$sid" --arg account "$account" --arg dist "$dist" --arg bucket "$bucket" \
    -f "$dir/bucket-policy.jq" "$input" > "$output"
}

cmd=${1:-}
shift || usage
# An empty later argument exits at the loop below, before prepare or
# bucket_policy can delete its output. Remove that file first so a failed
# re-run does not leave the previous config to be applied.
case "$cmd" in
  prepare|bucket-policy)
    if [ -n "${2-}" ]; then
      rm -f -- "$2"
    fi
    ;;
esac
for a in "$@"; do [ -n "$a" ] || usage; done
case "$cmd" in
  prepare)
    [ "$#" -eq 6 ] || usage
    prepare "$@"
    ;;
  check)
    [ "$#" -eq 6 ] || usage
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
