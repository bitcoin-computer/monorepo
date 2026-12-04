def arm:
  .FunctionAssociations.Items = ((.FunctionAssociations.Items // []) + [{FunctionARN: $arn, EventType: "viewer-request"}])
  | .FunctionAssociations.Quantity = (.FunctionAssociations.Items | length)
  | if (.OriginRequestPolicyId // "") != "" then .
    elif (.CachePolicyId // "") == "" then .
    else .OriginRequestPolicyId = $originPolicy end;
def caching_off:
  .CachePolicyId = $cachingDisabled
  | del(.ForwardedValues, .MinTTL, .MaxTTL, .DefaultTTL);
. as $doc
| .DistributionConfig.Origins.Items |= map(
    if .S3OriginConfig then
      .OriginAccessControlId = $oac
      | .S3OriginConfig.OriginAccessIdentity = ""
    else . end
  )
| .DistributionConfig.CacheBehaviors.Items = (
    [ ($doc.DistributionConfig.CacheBehaviors.Items // [])[]
      | if .PathPattern == "/sdn-list.json" then caching_off else . end
      | arm ]
    + (
        if any(($doc.DistributionConfig.CacheBehaviors.Items // [])[]; .PathPattern == "/sdn-list.json")
        then []
        else [
          $doc.DistributionConfig.DefaultCacheBehavior
          | .PathPattern = "/sdn-list.json"
          | caching_off
          | arm
        ]
        end
      )
  )
| .DistributionConfig.CacheBehaviors.Quantity = (.DistributionConfig.CacheBehaviors.Items | length)
| .DistributionConfig.DefaultCacheBehavior |= arm
| .DistributionConfig
