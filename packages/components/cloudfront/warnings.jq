def behavior_name: .PathPattern // "(default)";
[
  .DistributionConfig.DefaultCacheBehavior,
  (.DistributionConfig.CacheBehaviors.Items // [])[]
][]
| if (.CachePolicyId // "") == "" then
    "Behavior \(behavior_name) has legacy cache settings and no cache policy. An origin request policy requires a cache policy, so none is added. Give this behavior a cache policy, then set the origin request policy."
  else empty end
