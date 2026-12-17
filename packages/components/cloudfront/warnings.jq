def behavior_name: .PathPattern // "(default)";
[
  .DistributionConfig.DefaultCacheBehavior,
  (.DistributionConfig.CacheBehaviors.Items // [])[]
][]
| if (.CachePolicyId // "") == "" then
    "Behavior \(behavior_name) has legacy cache settings and no cache policy. An origin request policy requires a cache policy, so prepare stopped. Give this behavior a cache policy, then run prepare again."
  else empty end
