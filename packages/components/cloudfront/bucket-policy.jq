def statements:
  if .Statement == null then []
  elif (.Statement | type) == "array" then .Statement
  else [.Statement] end;
.Version = (.Version // "2012-10-17")
| .Statement = (
    (statements | map(select(.Sid != $sid)))
    + [{
        Sid: $sid,
        Effect: "Allow",
        Principal: { Service: "cloudfront.amazonaws.com" },
        Action: "s3:GetObject",
        Resource: ("arn:aws:s3:::" + $bucket + "/*"),
        Condition: {
          StringEquals: {
            "AWS:SourceArn": ("arn:aws:cloudfront::" + $account + ":distribution/" + $dist)
          }
        }
      }]
  )
