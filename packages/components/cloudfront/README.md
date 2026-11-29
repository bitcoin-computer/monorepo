# Residency CloudFront function

`geoblock.js` is the viewer-request function for the hosted DEX, explorer, and wallet. Runtime `cloudfront-js-2.0`. It returns the plain 403 block page for US-CA, US-NY, CU, IR, KP, UA-43, UA-40, UA-14, and UA-09.

The distributions are not in this repo. Run these steps once in the account that serves the three sites. Repeat the distribution update for each distribution id.

```bash
FUNCTION=bc-residency-geoblock
FILE=packages/components/cloudfront/geoblock.js

aws cloudfront create-function \
  --name "$FUNCTION" \
  --function-config '{"Comment":"Refuse restricted regions for the hosted DEX, explorer, and wallet","Runtime":"cloudfront-js-2.0"}' \
  --function-code "fileb://${FILE}"

ETAG=$(aws cloudfront describe-function --name "$FUNCTION" --stage DEVELOPMENT --query ETag --output text)
aws cloudfront publish-function --name "$FUNCTION" --if-match "$ETAG"

# Adds CloudFront-Viewer-Country and CloudFront-Viewer-Country-Region to the
# cache key so the viewer-request function can read them. Does not forward
# viewer headers to the S3 origin.
POLICY_ID=$(aws cloudfront create-cache-policy --cache-policy-config '{
  "Name": "bc-residency-viewer-region",
  "Comment": "Viewer country and region for the residency function",
  "DefaultTTL": 86400,
  "MaxTTL": 31536000,
  "MinTTL": 0,
  "ParametersInCacheKeyAndForwardedToOrigin": {
    "EnableAcceptEncodingGzip": true,
    "EnableAcceptEncodingBrotli": true,
    "HeadersConfig": {
      "HeaderBehavior": "whitelist",
      "Headers": {
        "Quantity": 2,
        "Items": ["CloudFront-Viewer-Country", "CloudFront-Viewer-Country-Region"]
      }
    },
    "CookiesConfig": { "CookieBehavior": "none" },
    "QueryStringsConfig": { "QueryStringBehavior": "none" }
  }
}' --query 'CachePolicy.Id' --output text)

ARN=$(aws cloudfront describe-function --name "$FUNCTION" --stage LIVE --query 'FunctionSummary.FunctionARN' --output text)

# DEX, explorer, and wallet. Replace the id.
DIST_ID=E123EXAMPLE
aws cloudfront get-distribution-config --id "$DIST_ID" > /tmp/bc-dist.json
jq --arg arn "$ARN" --arg policy "$POLICY_ID" '
  def arm:
    .CachePolicyId = $policy
    | .FunctionAssociations.Items = (
        ((.FunctionAssociations.Items // []) | map(select(.EventType != "viewer-request")))
        + [{FunctionARN: $arn, EventType: "viewer-request"}]
      )
    | .FunctionAssociations.Quantity = (.FunctionAssociations.Items | length);
  .DistributionConfig.DefaultCacheBehavior |= arm
  | .DistributionConfig.CacheBehaviors.Items = ((.DistributionConfig.CacheBehaviors.Items // []) | map(arm))
  | .DistributionConfig.CacheBehaviors.Quantity = (.DistributionConfig.CacheBehaviors.Items | length)
  | .DistributionConfig
' /tmp/bc-dist.json > /tmp/bc-dist-config.json
aws cloudfront update-distribution \
  --id "$DIST_ID" \
  --if-match "$(jq -r .ETag /tmp/bc-dist.json)" \
  --distribution-config "file:///tmp/bc-dist-config.json"
```

A later edit uses `aws cloudfront update-function` with the DEVELOPMENT ETag, then `publish-function` again. If `CloudFront-Viewer-Country` is absent, the function lets the request through.
