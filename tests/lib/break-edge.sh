#!/usr/bin/env bash
# The break-checks for the Edge build. There is no gateway copy to break: the zips are made
# by package.sh from the working tree, so a file is edited (or removed) in the working tree,
# tests/edge.spec.js must fail, and the file is restored from git (the tree must be clean).
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 2
git diff --quiet -- package.sh build_views.py project tools || { echo "break-edge: package.sh, build_views.py or project/ has uncommitted changes"; exit 2; }
rc=0
e() {  # e <label> <old|REMOVE|CREATE> <new> [file, default package.sh]
  f=${4:-package.sh}; spec=${5:-tests/edge.spec.js}
  python3 - "$2" "$3" "$f" <<'PY' || { echo "BREAK-CHECK ERROR [$1]: old text not found"; rc=1; return; }
import os, sys
old, new, f = sys.argv[1:4]
if old == 'REMOVE':
    os.remove(f); sys.exit(0)
if old == 'CREATE':
    open(f, 'w').write(new); sys.exit(0)
s = open(f).read()
if old not in s: sys.exit(1)
open(f, 'w').write(s.replace(old, new))
PY
  out=$(node --test "$spec" 2>&1); r1=$?
  git checkout -q -- "$f" 2>/dev/null || rm -f "$f"
  same=identical; git diff --quiet -- "$f" || same=DIFFERENT; [ -e "$f" ] && ! git ls-files --error-unmatch "$f" >/dev/null 2>&1 && same=DIFFERENT
  node --test "$spec" >/dev/null 2>&1; r2=$?
  fails=$(echo "$out" | grep -E '^\s*not ok' | head -3 | sed 's/^ *//' | paste -sd'|')
  echo "BREAK-CHECK [$1] broken: test $([ $r1 -ne 0 ] && echo FAILED || echo PASSED-UNEXPECTEDLY) ($fails) | restored: package.sh $same | rerun: $([ $r2 -eq 0 ] && echo passed || echo FAILED)"
  { [ $r1 -ne 0 ] && [ $same = identical ] && [ $r2 -eq 0 ]; } || rc=1
}
e "Edge: the tag-path substitution is dropped from package.sh" '        -e "s/\[AlarmDemo\]/[${EDGE_PROVIDER}]/g" \' '        -e "s/ZZZ_NOTHING/[${EDGE_PROVIDER}]/g" \'
e "Edge: the Edge title is not applied" 'p["title"] = p["title"].replace("ACME Alarm Demo", "ACME Alarm Demo (Edge)", 1)' 'pass'
e "Edge: the database connection is renamed along with the provider" '        -e "s/prov:AlarmDemo:/prov:${EDGE_PROVIDER}:/g"' '        -e "s/prov:AlarmDemo:/prov:${EDGE_PROVIDER}:/g" -e "s/AlarmDemoDB/edgeDB/g"'
e "Edge: PROVIDER is left as AlarmDemo" 'sed -i "s/^PROVIDER = \"AlarmDemo\"/PROVIDER = \"${EDGE_PROVIDER}\"/" "$edge/$ALARMS"' 'true'
e "Edge: a view is missing from the repo that the generator writes" REMOVE '' project/com.inductiveautomation.perspective/views/AlarmDemo/Widgets/Motor/view.json
e "Edge: a tag path in the views names a tag that is not in the tree" 'live_bind("Duty")' 'live_bind("Dutyy")' build_views.py
e "Edge: package.sh makes no Edge zip" 'pkg_zip "$edge" "${PKG_NAME}_Edge"' 'true'
e "Stand-in packager: an untracked file under project/ is shipped" CREATE 'stray' project/zz-untracked.txt
e "import-project.js: a credentials file without the gateway shadows the environment login" '(!user || !pass) && process.env.IGN_ADMIN_PASSWORD' '!CREDS && process.env.IGN_ADMIN_PASSWORD' tools/import-project.js tests/tools.spec.js
e "import-project.js: the project is typed under another name (the dialog closes, the exact name is not listed)" "pressSequentially(PROJECT, { delay: 25 })" "pressSequentially(PROJECT + 'X', { delay: 25 })" tools/import-project.js tests/import.spec.js
exit $rc
