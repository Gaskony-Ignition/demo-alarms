#!/usr/bin/env bash
# Install the Edge zip (and the test probe, as a resource inside the one Edge project) on an Ignition Edge gateway running in a container,
# the way docs/EDGE.md describes - Edge has no Import Project page: unzip over the gateway's
# project folder, chown, restart so it scans. Then arm the probe with PROBE_TOKEN.
#
#   IGN_EDGE_CONTAINER=ign-edge PROBE_TOKEN=... [EDGE_URL=http://localhost:8089] tests/lib/load-edge.sh
#
# The container is a throwaway: `docker run -e IGNITION_EDITION=edge inductiveautomation/ignition:8.3.11`
# in trial mode. The probe is test-only (see docs/TESTING.md): never on a real gateway.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
: "${IGN_EDGE_CONTAINER:?set IGN_EDGE_CONTAINER to the container name of the Edge gateway}"
: "${PROBE_TOKEN:?set PROBE_TOKEN to a token you generate for the run, 16+ characters}"
URL="${EDGE_URL:-http://localhost:8089}"
C="$IGN_EDGE_CONTAINER"
D=/usr/local/bin/ignition/data/projects
ws=$("$HERE/tests/lib/build.sh")
tmp=$(mktemp -d); trap 'rm -rf "$tmp" "$(dirname "$ws")"' EXIT
mkdir "$tmp/edge"; unzip -q "$ws/dist/Alarm_Demo_Edge.zip" -d "$tmp/edge"
docker exec -u root "$C" sh -c "rm -rf $D/Edge $D/AlarmDemoProbe; mkdir -p $D/Edge"
tar -C "$tmp/edge" -cf - . | docker exec -i -u root "$C" tar -C $D/Edge -xf -
# Edge runs exactly one project, so the probe goes inside it as one more WebDev resource (Edge refuses a second
# project): it answers at /system/webdev/Edge/probe, which the specs reach with PROBE_PROJECT=Edge.
tar -C "$HERE/tests/probe/com.inductiveautomation.webdev/resources" -cf - probe | docker exec -i -u root "$C" tar -C $D/Edge/com.inductiveautomation.webdev/resources -xf -
docker exec -u root "$C" chown -R ignition:ignition $D/Edge
docker restart "$C" >/dev/null
for _ in $(seq 1 60); do
  [ "$(curl -s "$URL/StatusPing" | grep -c RUNNING)" = 1 ] && curl -s "$URL/system/webdev/Edge/admin?cmd=version" | grep -q '"ok":true' && break
  sleep 3
done
curl -s "$URL/system/webdev/Edge/admin?cmd=version" | grep -q '"ok":true' || { echo "load-edge.sh: the Edge project did not come up" >&2; exit 1; }
armed=$(curl -s -H "X-Probe-Token: $PROBE_TOKEN" "$URL/system/webdev/Edge/probe?cmd=arm")
case "$armed" in *'"ok":true'*) echo "load-edge.sh: Edge project and probe loaded on $URL" ;; *) echo "load-edge.sh: could not arm the probe: $armed" >&2; exit 1 ;; esac
