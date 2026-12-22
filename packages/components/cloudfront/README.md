# Residency CloudFront function

`geoblock.js` is the viewer-request function for the hosted DEX, explorer, and wallet. Runtime `cloudfront-js-2.0`. It returns the plain 403 block page for US-CA, US-NY, CU, IR, KP, UA-43, UA-40, UA-14, and UA-09.

CloudFront already resolves the viewer to a country and region, so the apps no longer ship or query an IP-to-location list.

A viewer-request function can read `CloudFront-Viewer-Country` and `CloudFront-Viewer-Country-Region` when the origin request policy lists them. Put both headers on one origin request policy and keep the behavior's current cache policy, so the cache key stays the same. An origin request policy requires a cache policy on that same behavior. The policy this script creates forwards only those two headers. `prepare` sets it where a behavior has a cache policy and no origin request policy. `prepare` and `check` accept only the id passed as `ORIGIN_POLICY_ID`. They stop if a behavior already has a different origin request policy. Add the two headers to that behavior's own policy, then pass that policy's id as `ORIGIN_POLICY_ID`. Point the behavior at the policy this script creates only if it forwards nothing else you need. Moving a behavior onto that policy drops cookies, query strings, or CORS headers it still needs. `prepare` stops if a behavior has legacy cache settings and no cache policy. Give that behavior a cache policy, then run `prepare` again. `check` fails if a behavior has no origin request policy, a different one from the id you passed, or an origin request policy without a cache policy. `check` also fails when `BUCKET` is not the bucket behind the site origin `ORIGIN_ID`.

CloudFront does not add `CloudFront-Viewer-Country-Region` for requests that originate from the AWS network. A missing country header, and for a US or UA viewer a missing region header, returns the block page. An unknown or unrecognised country or region value is blocked the same way.

The distributions are not in this repo. Create the function, the origin request policy, and the origin access control once in the account that serves the three sites. Then run the per-distribution steps for each distribution id. Those steps look up the existing function, policy, and origin access control by name, so a re-run or a second distribution does not create them again. `E123EXAMPLE` is a placeholder. Run `distribution.sh`. Do not source it.

CloudFront allows one viewer-request association per behavior. That includes a Lambda@Edge viewer-request association. If a behavior already has a different viewer-request function, or a Lambda@Edge viewer-request association, combine that code with `geoblock.js` and publish the combined function. `prepare` stops instead of removing it. A behavior whose viewer-request function is already this function's ARN is left in place, so a re-run works.

Self-hosters turn region blocking off by not attaching this function. Turn the first-use attestation off with `VITE_ATTESTATION=false` in `.env.production.local` for the wallet, explorer, and DEX. That file overrides `.env.production`. A copied `.env` does not.

```bash
FUNCTION=bc-residency-geoblock
FILE=packages/components/cloudfront/geoblock.js
SCRIPT=packages/components/cloudfront/distribution.sh

aws cloudfront create-function \
  --name "$FUNCTION" \
  --function-config '{"Comment":"Refuse restricted regions for the hosted DEX, explorer, and wallet","Runtime":"cloudfront-js-2.0"}' \
  --function-code "fileb://${FILE}"

ETAG=$(aws cloudfront describe-function --name "$FUNCTION" --stage DEVELOPMENT --query ETag --output text)
aws cloudfront publish-function --name "$FUNCTION" --if-match "$ETAG"

# Not a cache policy. The function reads these headers from the viewer-request event.
ORIGIN_POLICY_ID=$(aws cloudfront create-origin-request-policy --origin-request-policy-config '{
  "Name": "bc-residency-viewer-region",
  "Comment": "Viewer country and region for the residency function. Not part of the cache key.",
  "HeadersConfig": {
    "HeaderBehavior": "whitelist",
    "Headers": {
      "Quantity": 2,
      "Items": ["CloudFront-Viewer-Country", "CloudFront-Viewer-Country-Region"]
    }
  },
  "CookiesConfig": { "CookieBehavior": "none" },
  "QueryStringsConfig": { "QueryStringBehavior": "none" }
}' --query 'OriginRequestPolicy.Id' --output text)

OAC_ID=$(aws cloudfront create-origin-access-control --origin-access-control-config '{
  "Name": "bc-residency-oac",
  "Description": "Read the hosted app from CloudFront only",
  "SigningProtocol": "sigv4",
  "SigningBehavior": "always",
  "OriginAccessControlOriginType": "s3"
}' --query 'OriginAccessControl.Id' --output text)
```

Repeat this block for each distribution. It removes the previous fetch and config first, then looks up the published function, the origin request policy, and the origin access control by name.

```bash
FUNCTION=bc-residency-geoblock
SCRIPT=packages/components/cloudfront/distribution.sh
rm -f /tmp/bc-dist.json /tmp/bc-dist-config.json
unset BC_DIST_PREPARED

ARN=$(aws cloudfront describe-function --name "$FUNCTION" --stage LIVE --query 'FunctionSummary.FunctionMetadata.FunctionARN' --output text)
# prepare and check accept only ORIGIN_POLICY_ID. If a behavior already has
# its own origin request policy, add the two headers to that policy and set
# ORIGIN_POLICY_ID to that policy's id instead of the lookup below.
ORIGIN_POLICY_ID=$(aws cloudfront list-origin-request-policies --type custom --query "OriginRequestPolicyList.Items[?OriginRequestPolicy.OriginRequestPolicyConfig.Name=='bc-residency-viewer-region'].OriginRequestPolicy.Id | [0]" --output text)
OAC_ID=$(aws cloudfront list-origin-access-controls --query "OriginAccessControlList.Items[?Name=='bc-residency-oac'].Id | [0]" --output text)

DIST_ID=E123EXAMPLE
ORIGIN_ID=your-site-origin
if [ -n "$ARN" ] && [ "$ARN" != None ] &&
  [ -n "$ORIGIN_POLICY_ID" ] && [ "$ORIGIN_POLICY_ID" != None ] &&
  [ -n "$OAC_ID" ] && [ "$OAC_ID" != None ] &&
  aws cloudfront get-distribution-config --id "$DIST_ID" > /tmp/bc-dist.json &&
  [ -s /tmp/bc-dist.json ] &&
  bash "$SCRIPT" prepare /tmp/bc-dist.json /tmp/bc-dist-config.json "$ARN" "$ORIGIN_POLICY_ID" "$OAC_ID" "$ORIGIN_ID"; then
  BC_DIST_PREPARED=1
fi
diff -u <(jq -S .DistributionConfig /tmp/bc-dist.json) <(jq -S . /tmp/bc-dist-config.json) || true
```

If `prepare` stops because an origin is an S3 website endpoint, move that origin to the S3 REST endpoint first. Origin Access Control does not apply to a website endpoint, and Block Public Access would take the site offline. Do not change the bucket until the origin is the REST endpoint.

If `prepare` stops because a viewer-request function or a Lambda@Edge association is already attached, combine it with `geoblock.js` and run `prepare` again with the combined function's ARN. If the attached function is already this ARN, `prepare` keeps it.

Read the diff before applying it. The only cache policy that should change is `/sdn-list.json`, which uses CachingDisabled (`4135ea2d-6df8-44a3-9df3-4b5a84be39ad`). Every other behavior keeps its current cache policy. `prepare` adds `/sdn-list.json` as the first cache behavior, ahead of a wider pattern such as `*.json`, so that pattern does not cache the list. `prepare` and `check` accept only `ORIGIN_POLICY_ID`. They stop if a behavior has a different origin request policy. Add `CloudFront-Viewer-Country` and `CloudFront-Viewer-Country-Region` to that behavior's own policy, then pass that policy's id as `ORIGIN_POLICY_ID`. Point the behavior at the `bc-residency-viewer-region` policy only if it forwards nothing else you need. Cookies, query strings, or CORS headers the behavior still needs are not on that policy. `prepare` stops on a legacy behavior with no cache policy. Give it a cache policy, then run `prepare` again. The diff sets Origin Access Control on the origin `$ORIGIN_ID`, the site bucket. Skip an origin that is not `$ORIGIN_ID`. `/sdn-list.json` is not in this repo; the path behavior is there so a deployed list is not cached.

Grant the bucket permission before `update-distribution`. `update-distribution` runs only when this run's `prepare` set `BC_DIST_PREPARED`, so a previous `/tmp/bc-dist-config.json` is not applied. If the bucket is private today with an origin access identity, switching the origin to Origin Access Control first would stop the site until this statement is in place. Keep the origin access identity statement. `put-bucket-policy` replaces the whole policy, so merge, then apply. If reading the policy fails for any reason other than a missing policy, stop. Do not apply an empty policy, and do not run `update-distribution` unless `put-bucket-policy` succeeds.

```bash
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
BUCKET=your-site-bucket
rm -f /tmp/bc-bucket-policy.json

if aws s3api get-bucket-policy --bucket "$BUCKET" --query Policy --output text > /tmp/bc-bucket-policy.json 2>/tmp/bc-bucket-policy.err; then
  true
elif grep -q NoSuchBucketPolicy /tmp/bc-bucket-policy.err; then
  printf '%s\n' '{"Version":"2012-10-17","Statement":[]}' > /tmp/bc-bucket-policy.json
else
  cat /tmp/bc-bucket-policy.err >&2
fi

if [ -s /tmp/bc-bucket-policy.json ]; then
  bash "$SCRIPT" bucket-policy /tmp/bc-bucket-policy.json /tmp/bc-bucket-policy-new.json "$ACCOUNT" "$DIST_ID" "$BUCKET"
  diff -u <(jq -S . /tmp/bc-bucket-policy.json) <(jq -S . /tmp/bc-bucket-policy-new.json) || true
  if [ -s /tmp/bc-bucket-policy-new.json ] && aws s3api put-bucket-policy --bucket "$BUCKET" --policy file:///tmp/bc-bucket-policy-new.json; then
    if [ "${BC_DIST_PREPARED:-}" = 1 ] && [ -s /tmp/bc-dist-config.json ]; then
      aws cloudfront update-distribution \
        --id "$DIST_ID" \
        --if-match "$(jq -r .ETag /tmp/bc-dist.json)" \
        --distribution-config file:///tmp/bc-dist-config.json
    fi
  fi
fi
```

After the distribution is deployed, and again after any later distribution change, fetch the config and check it. The check fails if the fetch failed and left an empty file, the config has no cache behaviors, a behavior lost the function, a behavior has no origin request policy or a different one, a behavior has an origin request policy without a cache policy, the site bucket origin `$ORIGIN_ID` lost Origin Access Control, or `BUCKET` is not the bucket behind that origin. It does not read the previous config.

```bash
BUCKET=your-site-bucket
aws cloudfront get-distribution-config --id "$DIST_ID" > /tmp/bc-dist-after.json &&
  [ -s /tmp/bc-dist-after.json ] &&
  bash "$SCRIPT" check /tmp/bc-dist-after.json "$ARN" "$ORIGIN_POLICY_ID" "$OAC_ID" "$ORIGIN_ID" "$BUCKET"
```

`check` prints `distribution check ok` only when the live config matches. An empty file, including one left by a failed fetch, does not. A missing previous config does not matter: `check` does not take one. Turn on Block Public Access only after that line. `bucket-policy` keeps an existing public-read statement. Once Block Public Access is on, a re-run of `put-bucket-policy` is refused while that statement remains. Remove the public-read statement, then turn on Block Public Access. A direct request for an object, such as `https://BUCKET.s3.amazonaws.com/index.html`, must then fail.

```bash
BUCKET=your-site-bucket
rm -f /tmp/bc-bucket-policy.json /tmp/bc-bucket-policy-new.json /tmp/bc-bucket-policy.err
policy_ready=0
if aws s3api get-bucket-policy --bucket "$BUCKET" --query Policy --output text > /tmp/bc-bucket-policy.json 2>/tmp/bc-bucket-policy.err; then
  if jq -f packages/components/cloudfront/drop-public-read.jq /tmp/bc-bucket-policy.json > /tmp/bc-bucket-policy-new.json &&
    aws s3api put-bucket-policy --bucket "$BUCKET" --policy file:///tmp/bc-bucket-policy-new.json; then
    policy_ready=1
  fi
elif grep -q NoSuchBucketPolicy /tmp/bc-bucket-policy.err; then
  policy_ready=1
else
  cat /tmp/bc-bucket-policy.err >&2
fi
if [ "$policy_ready" = 1 ]; then
  aws s3api put-public-access-block \
    --bucket "$BUCKET" \
    --public-access-block-configuration '{"BlockPublicAcls":true,"IgnorePublicAcls":true,"BlockPublicPolicy":true,"RestrictPublicBuckets":true}'
fi
```

Check the published function, then check each app. `test-function` shows that the code returns the block page. It does not show that the distribution is attached. After attachment, a request from a restricted country must return 403 and the title "This application is not available in your region". Do that for the DEX, the explorer, and the wallet. Sending `CloudFront-Viewer-Country` yourself is not that check: CloudFront sets the header. If the header is missing, the function returns the block page.

```bash
cat > /tmp/bc-geoblock-event.json <<'EOF'
{
  "version": "1.0",
  "context": { "eventType": "viewer-request" },
  "viewer": { "ip": "198.51.100.11" },
  "request": {
    "method": "GET",
    "uri": "/",
    "querystring": {},
    "headers": {
      "host": { "value": "example.invalid" },
      "cloudfront-viewer-country": { "value": "IR" }
    },
    "cookies": {}
  }
}
EOF

if [ -s /tmp/bc-geoblock-event.json ]; then
  ETAG=$(aws cloudfront describe-function --name "$FUNCTION" --stage DEVELOPMENT --query ETag --output text)
  aws cloudfront test-function \
    --name "$FUNCTION" \
    --if-match "$ETAG" \
    --stage DEVELOPMENT \
    --event-object fileb:///tmp/bc-geoblock-event.json
fi
```

`FunctionOutput` must contain `"statusCode":403` and `not available in your region`.

A later edit uses `aws cloudfront update-function` with the DEVELOPMENT ETag, then `publish-function` again. Run `check` again after the distribution change.
