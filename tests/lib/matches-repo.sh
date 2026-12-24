#!/usr/bin/env bash
# Does the gateway's copy of the project match the repo? Builds the dev project with
# package.sh, copies the gateway's project folder out of the container and compares
# every file. resource.json files are compared without their lastModification
# timestamp, which package.sh stamps fresh on every build; everything else is
# compared byte for byte. Exit 0 when they match, 1 (listing the differences) when not.
#   CONTAINER (default ign-test), PROJECT (default AlarmDemo)
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CONTAINER="${CONTAINER:-ign-test}"; PROJECT="${PROJECT:-AlarmDemo}"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
ws=$("$HERE/tests/lib/build.sh" 2>/dev/null | tail -1)
mkdir "$W/repo"; unzip -q "$ws/dist/Alarm_Demo.zip" -d "$W/repo"; rm -rf "$(dirname "$ws")"
docker cp "$CONTAINER:/usr/local/bin/ignition/data/projects/$PROJECT" "$W/gateway" >/dev/null
python3 - "$W/repo" "$W/gateway" <<'PY'
import json, os, sys
repo, gw = sys.argv[1:3]
def files(root):
    out = {}
    for d, _, fs in os.walk(root):
        for f in fs:
            p = os.path.join(d, f)
            out[os.path.relpath(p, root)] = p
    return out
a, b = files(repo), files(gw)
bad = [f"only in repo build: {n}" for n in sorted(set(a) - set(b))] + [f"only on gateway: {n}" for n in sorted(set(b) - set(a))]
def norm(p):
    raw = open(p, 'rb').read()
    if p.endswith('resource.json'):
        j = json.loads(raw)
        if isinstance(j.get('files'), list): j['files'] = sorted(j['files'])
        j.get('attributes', {}).pop('lastModification', None)
        j.get('attributes', {}).pop('lastModificationSignature', None)
        return json.dumps(j, sort_keys=True).encode()
    return raw.rstrip(b'\n')
for n in sorted(set(a) & set(b)):
    if norm(a[n]) != norm(b[n]):
        bad.append(f"differs: {n}")
print("\n".join(bad) if bad else f"gateway copy matches the repo build ({len(a)} files)")
sys.exit(1 if bad else 0)
PY
