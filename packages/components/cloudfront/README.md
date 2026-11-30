# Residency CloudFront function

`geoblock.js` is the viewer-request function for the hosted DEX, explorer, and wallet. Runtime `cloudfront-js-2.0`. It returns the plain 403 block page for US-CA, US-NY, CU, IR, KP, UA-43, UA-40, UA-14, and UA-09.

CloudFront already resolves the viewer to a country and region, so the apps no longer ship or query an IP-to-location list.

A viewer-request function can read `CloudFront-Viewer-Country` and `CloudFront-Viewer-Country-Region` when either the cache policy or the origin request policy lists them. List the two headers on an origin request policy and keep the behavior's current cache policy, so the cache key stays the same. An origin request policy requires a cache policy on that same behavior.

The distributions are not in this repo. Run these steps once in the account that serves the three sites, then repeat the distribution update for each distribution id. `E123EXAMPLE` is a placeholder.

CloudFront allows one viewer-request function per behavior. If a behavior already has one, such as a deep-link function, combine that code with `geoblock.js` and publish the combined function. The steps below stop instead of removing the existing function.

Self-hosters turn region blocking off by not attaching this function. Turn the first-use attestation off with `VITE_ATTESTATION=false` in `.env.production.local` for the wallet, explorer, and DEX. That file overrides `.env.production`. A copied `.env` does not.

```bash
FUNCTION=bc-residency-geoblock
FILE=packages/components/cloudfront/geoblock.js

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

# Private S3 origin, so the bucket URL cannot serve the files.
OAC_ID=$(aws cloudfront create-origin-access-control --origin-access-control-config '{
  "Name": "bc-residency-oac",
  "Description": "Read the hosted app from CloudFront only",
  "SigningProtocol": "sigv4",
  "SigningBehavior": "always",
  "OriginAccessControlOriginType": "s3"
}' --query 'OriginAccessControl.Id' --output text)

ARN=$(aws cloudfront describe-function --name "$FUNCTION" --stage LIVE --query 'FunctionSummary.FunctionARN' --output text)

# Managed cache policy CachingDisabled. /sdn-list.json must not be cached.
CACHING_DISABLED=4135ea2d-6df8-44a3-9df3-4b5a84be39ad

DIST_ID=E123EXAMPLE
aws cloudfront get-distribution-config --id "$DIST_ID" > /tmp/bc-dist.json

if jq -e '
  [ .DistributionConfig.DefaultCacheBehavior, (.DistributionConfig.CacheBehaviors.Items // [])[] ]
  | map(select(any((.FunctionAssociations.Items // [])[]; .EventType == "viewer-request")))
  | length > 0
' /tmp/bc-dist.json >/dev/null; then
  echo "A behavior already has a viewer-request function. Combine it with geoblock.js, then attach that combined function."
  exit 1
fi

jq --arg arn "$ARN" --arg originPolicy "$ORIGIN_POLICY_ID" --arg oac "$OAC_ID" --arg cachingDisabled "$CACHING_DISABLED" '
  def arm:
    .OriginRequestPolicyId = $originPolicy
    | .FunctionAssociations.Items = ((.FunctionAssociations.Items // []) + [{FunctionARN: $arn, EventType: "viewer-request"}])
    | .FunctionAssociations.Quantity = (.FunctionAssociations.Items | length);
  .DistributionConfig.Origins.Items |= map(
    if .S3OriginConfig then
      .OriginAccessControlId = $oac
      | .S3OriginConfig.OriginAccessIdentity = ""
    else . end
  )
  | .DistributionConfig.DefaultCacheBehavior |= arm
  | .DistributionConfig.CacheBehaviors.Items = (
      [ (.DistributionConfig.CacheBehaviors.Items // [])[]
        | if .PathPattern == "/sdn-list.json" then .CachePolicyId = $cachingDisabled else . end
        | arm ]
      + (
          if any((.DistributionConfig.CacheBehaviors.Items // [])[]; .PathPattern == "/sdn-list.json")
          then []
          else [
            .DistributionConfig.DefaultCacheBehavior
            | .PathPattern = "/sdn-list.json"
            | .CachePolicyId = $cachingDisabled
          ]
          end
        )
    )
  | .DistributionConfig.CacheBehaviors.Quantity = (.DistributionConfig.CacheBehaviors.Items | length)
  | .DistributionConfig
' /tmp/bc-dist.json > /tmp/bc-dist-config.json

diff -u <(jq -S .DistributionConfig /tmp/bc-dist.json) <(jq -S . /tmp/bc-dist-config.json) || true
```

Read the diff before applying it. The only cache policy that should change is `/sdn-list.json`, which uses CachingDisabled (`4135ea2d-6df8-44a3-9df3-4b5a84be39ad`). Every other behavior keeps its current cache policy. The diff also sets Origin Access Control on each S3 origin. Skip an origin that is not the site bucket. `/sdn-list.json` is not in this repo; the path behavior is there so a deployed list is not cached.

```bash
aws cloudfront update-distribution \
  --id "$DIST_ID" \
  --if-match "$(jq -r .ETag /tmp/bc-dist.json)" \
  --distribution-config "file:///tmp/bc-dist-config.json"
```

Make the site bucket private. `put-bucket-policy` replaces the whole policy, so merge this statement into the existing policy first. Turn on Block Public Access. A direct request for an object, such as `https://BUCKET.s3.amazonaws.com/index.html`, must fail.

```bash
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
BUCKET=your-site-bucket

aws s3api put-public-access-block \
  --bucket "$BUCKET" \
  --public-access-block-configuration '{"BlockPublicAcls":true,"IgnorePublicAcls":true,"BlockPublicPolicy":true,"RestrictPublicBuckets":true}'
```

```json
{
  "Sid": "AllowCloudFrontServicePrincipalReadOnly",
  "Effect": "Allow",
  "Principal": { "Service": "cloudfront.amazonaws.com" },
  "Action": "s3:GetObject",
  "Resource": "arn:aws:s3:::BUCKET/*",
  "Condition": {
    "StringEquals": {
      "AWS:SourceArn": "arn:aws:cloudfront::ACCOUNT:distribution/DIST_ID"
    }
  }
}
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

A later edit uses `aws cloudfront update-function` with the DEVELOPMENT ETag, then `publish-function` again.
