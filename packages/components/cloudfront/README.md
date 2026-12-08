# Residency CloudFront function

`geoblock.js` is the viewer-request function for the hosted DEX, explorer, and wallet. Runtime `cloudfront-js-2.0`. It returns the plain 403 block page for US-CA, US-NY, CU, IR, KP, UA-43, UA-40, UA-14, and UA-09.

CloudFront already resolves the viewer to a country and region, so the apps no longer ship or query an IP-to-location list.

A viewer-request function can read `CloudFront-Viewer-Country` and `CloudFront-Viewer-Country-Region` when either the cache policy or the origin request policy lists them. List the two headers on an origin request policy and keep the behavior's current cache policy, so the cache key stays the same. An origin request policy requires a cache policy on that same behavior. `distribution.sh` sets the origin request policy only where a behavior has a cache policy and does not already have an origin request policy. If one is already set, leave it and add the two headers to that policy. A behavior that still uses legacy cache settings, with no cache policy, is left without an origin request policy.

CloudFront does not add `CloudFront-Viewer-Country-Region` for requests that originate from the AWS network. A US or UA request with no region header is allowed. Any missing header this decision needs lets the request through.

The distributions are not in this repo. Run these steps once in the account that serves the three sites, then repeat the distribution update for each distribution id. `E123EXAMPLE` is a placeholder. Run `distribution.sh`. Do not source it.

CloudFront allows one viewer-request function per behavior. If a behavior already has one, such as a deep-link function, combine that code with `geoblock.js` and publish the combined function. `prepare` stops instead of removing the existing function.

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

ARN=$(aws cloudfront describe-function --name "$FUNCTION" --stage LIVE --query 'FunctionSummary.FunctionARN' --output text)

DIST_ID=E123EXAMPLE
aws cloudfront get-distribution-config --id "$DIST_ID" > /tmp/bc-dist.json &&
  bash "$SCRIPT" prepare /tmp/bc-dist.json /tmp/bc-dist-config.json "$ARN" "$ORIGIN_POLICY_ID" "$OAC_ID"
diff -u <(jq -S .DistributionConfig /tmp/bc-dist.json) <(jq -S . /tmp/bc-dist-config.json) || true
```

If `prepare` stops because an origin is an S3 website endpoint, move that origin to the S3 REST endpoint first. Origin Access Control does not apply to a website endpoint, and Block Public Access would take the site offline. Do not change the bucket until the origin is the REST endpoint.

If `prepare` stops because a viewer-request function is already attached, combine it with `geoblock.js` and run `prepare` again with the combined function's ARN.

Read the warnings and the diff before applying them. The only cache policy that should change is `/sdn-list.json`, which uses CachingDisabled (`4135ea2d-6df8-44a3-9df3-4b5a84be39ad`). Every other behavior keeps its current cache policy. An existing origin request policy is left as it is: add `CloudFront-Viewer-Country` and `CloudFront-Viewer-Country-Region` to that policy. A legacy behavior with no cache policy does not get an origin request policy. Give it a cache policy first, then set the origin request policy. The diff sets Origin Access Control on each S3 REST origin. Skip an origin that is not the site bucket. `/sdn-list.json` is not in this repo; the path behavior is there so a deployed list is not cached.

Grant the bucket permission before `update-distribution`. If the bucket is private today with an origin access identity, switching the origin to Origin Access Control first would stop the site until this statement is in place. Keep the origin access identity statement. `put-bucket-policy` replaces the whole policy, so merge, then apply. If reading the policy fails for any reason other than a missing policy, stop. Do not apply an empty policy, and do not run `update-distribution` unless `put-bucket-policy` succeeds.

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
  if aws s3api put-bucket-policy --bucket "$BUCKET" --policy file:///tmp/bc-bucket-policy-new.json; then
    aws cloudfront update-distribution \
      --id "$DIST_ID" \
      --if-match "$(jq -r .ETag /tmp/bc-dist.json)" \
      --distribution-config file:///tmp/bc-dist-config.json
  fi
fi
```

After the distribution is deployed, and again after any later distribution change, fetch the config and check it. The check fails if the fetch failed and left an empty file, the config has no cache behaviors, a behavior lost the function, an origin request policy is not the one this update set or the one it kept, a legacy behavior gained an origin request policy without a cache policy, or an S3 REST origin lost Origin Access Control.

```bash
aws cloudfront get-distribution-config --id "$DIST_ID" > /tmp/bc-dist-after.json &&
  bash "$SCRIPT" check /tmp/bc-dist-after.json "$ARN" "$ORIGIN_POLICY_ID" "$OAC_ID" /tmp/bc-dist.json
```

`check` prints `distribution check ok` only when the live config matches. An empty file, including one left by a failed fetch, does not. Turn on Block Public Access only after that line. A direct request for an object, such as `https://BUCKET.s3.amazonaws.com/index.html`, must then fail.

```bash
aws s3api put-public-access-block \
  --bucket "$BUCKET" \
  --public-access-block-configuration '{"BlockPublicAcls":true,"IgnorePublicAcls":true,"BlockPublicPolicy":true,"RestrictPublicBuckets":true}'
```

Check the published function, then check each app. `test-function` shows that the code returns the block page. It does not show that the distribution is attached. After attachment, a request from a restricted country must return 403 and the title "This application is not available in your region". Do that for the DEX, the explorer, and the wallet. Sending `CloudFront-Viewer-Country` yourself is not that check: CloudFront sets the header. If the header is missing, the function lets the request through.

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

ETAG=$(aws cloudfront describe-function --name "$FUNCTION" --stage DEVELOPMENT --query ETag --output text)
aws cloudfront test-function \
  --name "$FUNCTION" \
  --if-match "$ETAG" \
  --stage DEVELOPMENT \
  --event-object fileb:///tmp/bc-geoblock-event.json
```

`FunctionOutput` must contain `"statusCode":403` and `not available in your region`.

A later edit uses `aws cloudfront update-function` with the DEVELOPMENT ETag, then `publish-function` again. Run `check` again after the distribution change.
