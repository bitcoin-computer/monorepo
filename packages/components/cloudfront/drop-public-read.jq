# Drop a public-read statement. bucket-policy keeps it so the site stays up
# until Block Public Access. Once that block is on, put-bucket-policy is
# refused while the statement remains.
def as_list:
  if . == null then []
  elif type == "array" then .
  else [.] end;
def wildcard_principal:
  . == "*"
  or ((.AWS // null) | if . == null then false
      elif type == "array" then any(. == "*")
      else . == "*" end);
def public_object_read:
  as_list | any(. == "s3:GetObject" or . == "s3:GetObject*" or . == "s3:*" or . == "*");
def public_read:
  (.Effect // "Allow") == "Allow"
  and (.Principal | wildcard_principal)
  and (.Action | public_object_read);
.Statement = ((.Statement | as_list) | map(select(public_read | not)))
