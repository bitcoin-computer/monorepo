#!/bin/sh
# Run once per Docker service start, only for an explicitly enabled project.
set -eu
project=${1:?Compose project required}
case "$project" in
  [!a-z0-9]*|*[!a-z0-9_-]*) echo "Invalid Compose project" >&2; exit 1 ;;
esac

# Use the existing container, including its original env, mounts and image.
# No compose up, implicit recreation, or fallback to a different project.
id=$(docker container ls -aq --no-trunc \
  --filter "label=com.docker.compose.project=$project" \
  --filter label=com.docker.compose.service=sync \
  --filter label=com.docker.compose.oneoff=False)
case "$id" in
  ''|*[!0-9a-f]*) echo "Expected exactly one sync container for $project" >&2; exit 1 ;;
esac
state=$(docker container inspect --format \
  '{{.HostConfig.RestartPolicy.Name}} {{.State.Status}} {{.State.ExitCode}}' "$id")
case "$state" in
  'no running 0') exit 0 ;; # Docker live restore
  'no exited 0'|'no exited 137'|'no exited 143'|'no exited 255') docker container start "$id" ;;
  *) echo "Refusing sync startup for $project ($state). Inspect the container logs." >&2; exit 1 ;;
esac
