def behaviors: [.DefaultCacheBehavior] + (.CacheBehaviors.Items // []);
def key: .PathPattern // "";
def behavior_name: if (.PathPattern // "") == "" then "(default)" else .PathPattern end;
def op: .OriginRequestPolicyId // "";
def cp: .CachePolicyId // "";
def fn: any((.FunctionAssociations.Items // [])[]; .EventType == "viewer-request" and .FunctionARN == $arn);
def website: (.DomainName // "") | test("s3-website"; "i");
def origin_errors:
  [
    (.Origins.Items // [])[] | select(website)
    | "Origin \(.DomainName) is an S3 website endpoint. Move it to the S3 REST endpoint."
  ],
  [
    (.Origins.Items // [])[] | select(.S3OriginConfig != null)
    | if (.OriginAccessControlId // "") != $oac then
        "Origin \(.Id // .DomainName) expected Origin Access Control \($oac)."
      elif (.S3OriginConfig.OriginAccessIdentity // "") != "" then
        "Origin \(.Id // .DomainName) still has an origin access identity on the distribution."
      else empty end
  ];
def behavior_errors($prev):
  (if fn then empty else "Behavior \(behavior_name) has no viewer-request function \($arn)." end),
  (if $prev == false then
     if cp == "" and op != "" then "Behavior \(behavior_name) has an origin request policy without a cache policy."
     elif cp != "" and op == "" then "Behavior \(behavior_name) has a cache policy and no origin request policy."
     else empty end
   elif $prev == null then
     if cp == "" then "Behavior \(behavior_name) has no cache policy."
     elif op != $originPolicy then "Behavior \(behavior_name) expected origin request policy \($originPolicy)."
     else empty end
   elif ($prev | op) != "" then
     if op != ($prev | op) then "Behavior \(behavior_name) origin request policy changed from \($prev | op)."
     else empty end
   elif ($prev | cp) == "" and cp == "" then
     if op != "" then "Behavior \(behavior_name) has an origin request policy without a cache policy."
     else empty end
   elif cp == "" then
     "Behavior \(behavior_name) lost its cache policy."
   elif op != $originPolicy then
     "Behavior \(behavior_name) expected origin request policy \($originPolicy)."
   else empty end);
.DistributionConfig as $a
| (if $hasBefore then
    ($before[0].DistributionConfig | behaviors | map({(key): .}) | add // {})
  else {} end) as $old
| [
    ($a | origin_errors),
    [
      ($a | behaviors[]) as $beh
      | ($beh | key) as $k
      | (if $hasBefore then ($old[$k] // null) else false end) as $prev
      | $beh | behavior_errors($prev)
    ],
    [
      if any(($a | behaviors[]); .PathPattern == "/sdn-list.json" and .CachePolicyId == $cachingDisabled) then empty
      else "/sdn-list.json must use CachingDisabled \($cachingDisabled)." end
    ]
  ]
| flatten
| .[]
