#!/usr/bin/env bash
# Take the test probe off an Edge gateway: it lives inside the one Edge project as a WebDev resource, so delete that
# resource's folder, restart the container so the project reloads, and require the probe URL to answer 404.
#
#   IGN_EDGE_CONTAINER=ign-edge [EDGE_URL=http://localhost:8089] tests/lib/unload-edge.sh
set -euo pipefail
: "${IGN_EDGE_CONTAINER:?set IGN_EDGE_CONTAINER to the container name of the Edge gateway}"
URL="${EDGE_URL:-http://localhost:8089}"
docker exec -u root "$IGN_EDGE_CONTAINER" rm -rf /usr/local/bin/ignition/data/projects/Edge/com.inductiveautomation.webdev/resources/probe
docker restart "$IGN_EDGE_CONTAINER" >/dev/null
for _ in $(seq 1 60); do
  curl -s "$URL/system/webdev/Edge/admin?cmd=version" | grep -q '"ok":true' && break
  sleep 3
done
code=$(curl -s -o /dev/null -w '%{http_code}' "$URL/system/webdev/Edge/probe?cmd=version")
[ "$code" = 404 ] || { echo "unload-edge.sh: the probe still answers (HTTP $code)" >&2; exit 1; }
echo "unload-edge.sh: the probe is gone from Edge (HTTP 404)"
