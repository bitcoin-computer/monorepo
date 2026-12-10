def behaviors: [.DefaultCacheBehavior] + (.CacheBehaviors.Items // []);
def behavior_name: if (.PathPattern // "") == "" then "(default)" else .PathPattern end;
def op: .OriginRequestPolicyId // "";
def cp: .CachePolicyId // "";
def fn: any((.FunctionAssociations.Items // [])[]; .EventType == "viewer-request" and .FunctionARN == $arn);
def behavior_errors:
  (if fn then empty else "Behavior \(behavior_name) has no viewer-request function \($arn)." end),
  (if op == "" then "Behavior \(behavior_name) has no origin request policy."
   elif op != $originPolicy then "Behavior \(behavior_name) has origin request policy \(op), expected \($originPolicy)."
   elif cp == "" then "Behavior \(behavior_name) has an origin request policy without a cache policy."
   else empty end);
def site_bucket:
  (.DomainName // "")
  | if test("\\.s3[.-]") then sub("\\.s3[.-].*$"; "")
    else "" end;
def origin_errors:
  ([.Origins.Items[]? | select(.Id == $originId)][0]) as $origin
  | if $origin == null then "Origin \($originId) was not found."
    elif (($origin.DomainName // "") | test("s3-website"; "i")) then
      "Origin \($origin.DomainName) is an S3 website endpoint. Move it to the S3 REST endpoint."
    elif $origin.S3OriginConfig == null then "Origin \($originId) is not an S3 origin."
    else
      (
        if ($origin.OriginAccessControlId // "") != $oac then
          "Origin \($originId) expected Origin Access Control \($oac)."
        elif ($origin.S3OriginConfig.OriginAccessIdentity // "") != "" then
          "Origin \($originId) still has an origin access identity on the distribution."
        else empty end
      ),
      (
        if ($origin | site_bucket) != $bucket then
          "BUCKET \($bucket) is not the bucket behind origin \($originId) (\($origin.DomainName)). The grant would apply to another bucket, and the site bucket would have none."
        else empty end
      )
    end;
.DistributionConfig as $a
| [
    [$a | origin_errors],
    [($a | behaviors[]) | behavior_errors],
    [
      if any(($a | behaviors[]); .PathPattern == "/sdn-list.json" and .CachePolicyId == $cachingDisabled) then empty
      else "/sdn-list.json must use CachingDisabled \($cachingDisabled)." end
    ]
  ]
| flatten
| .[]
