#!/usr/bin/env bash
# Install the Edge zip (and the test probe, as a resource inside the one Edge project) on an Ignition Edge gateway running in a container,
# the way docs/EDGE.md describes - Edge has no Import Project page: unzip over the gateway's
# project folder, chown, restart so it scans. The probe requires the Administrator login.
#
#   IGN_EDGE_CONTAINER=ign-edge [EDGE_URL=http://localhost:8089] tests/lib/load-edge.sh [--zip path] [--no-probe] [--over]
#
# --zip installs that Edge zip instead of a build of this tree; --over unzips it over the project that is there, as an
# upgrade does, instead of clearing the folder first.
#
# The container is a throwaway: `docker run -e IGNITION_EDITION=edge inductiveautomation/ignition:8.3.11`
# in trial mode. The probe is test-only (see docs/TESTING.md): never on a real gateway.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
: "${IGN_EDGE_CONTAINER:?set IGN_EDGE_CONTAINER to the container name of the Edge gateway}"
URL="${EDGE_URL:-http://localhost:8089}"
C="$IGN_EDGE_CONTAINER"
D=/usr/local/bin/ignition/data/projects
ZIP="" PROBE=1 OVER=0 ws=""
while [ $# -gt 0 ]; do case "$1" in --zip) ZIP="$2"; shift ;; --no-probe) PROBE=0 ;; --over) OVER=1 ;; *) echo "load-edge.sh: unknown argument $1" >&2; exit 2 ;; esac; shift; done
tmp=$(mktemp -d); trap 'rm -rf "$tmp" ${ws:+"$(dirname "$ws")"}' EXIT
if [ -z "$ZIP" ]; then ws=$("$HERE/tests/lib/build.sh"); ZIP="$ws/dist/Alarm_Demo_Edge.zip"; fi
mkdir "$tmp/edge"; unzip -q "$ZIP" -d "$tmp/edge"
[ "$OVER" = 1 ] || docker exec -u root "$C" sh -c "rm -rf $D/Edge $D/AlarmDemoProbe"
docker exec -u root "$C" mkdir -p "$D/Edge"
tar -C "$tmp/edge" -cf - . | docker exec -i -u root "$C" tar -C $D/Edge -xf -
# Edge runs exactly one project, so the probe goes inside it as one more WebDev resource (Edge refuses a second
# project): it answers at /system/webdev/Edge/probe, which the specs reach with PROBE_PROJECT=Edge.
[ "$PROBE" = 0 ] || tar -C "$HERE/tests/probe/com.inductiveautomation.webdev/resources" -cf - probe | docker exec -i -u root "$C" tar -C $D/Edge/com.inductiveautomation.webdev/resources -xf -
# $D as well: a gateway that has never had a project has no projects folder, so the mkdir above made it as root, and the
# gateway then faults at start ("unable to create resource dir").
docker exec -u root "$C" sh -c "chown ignition:ignition $D && chown -R ignition:ignition $D/Edge"
docker restart "$C" >/dev/null
for _ in $(seq 1 60); do
  [ "$(curl -s "$URL/StatusPing" | grep -c RUNNING)" = 1 ] && curl -s "$URL/system/webdev/Edge/admin?cmd=version" | grep -q '"ok":true' && break
  sleep 3
done
curl -s "$URL/system/webdev/Edge/admin?cmd=version" | grep -q '"ok":true' || { echo "load-edge.sh: the Edge project did not come up" >&2; exit 1; }
echo "load-edge.sh: Edge project$([ "$PROBE" = 0 ] || echo " and probe") loaded on $URL"
