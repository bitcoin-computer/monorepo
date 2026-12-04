def behavior_name: .PathPattern // "(default)";
[
  .DistributionConfig.DefaultCacheBehavior,
  (.DistributionConfig.CacheBehaviors.Items // [])[]
][]
| if (.OriginRequestPolicyId // "") != "" and .OriginRequestPolicyId != $originPolicy then
    "Behavior \(behavior_name) already has origin request policy \(.OriginRequestPolicyId). Left it in place. Add CloudFront-Viewer-Country and CloudFront-Viewer-Country-Region to that policy if they are missing."
  elif (.CachePolicyId // "") == "" then
    "Behavior \(behavior_name) has legacy cache settings and no cache policy. An origin request policy requires a cache policy, so none is added. Give this behavior a cache policy, then set the origin request policy."
  else empty end
