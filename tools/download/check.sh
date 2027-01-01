#!/usr/bin/env bash
# Fails when a project's copy of the shared download files is missing or has been changed, or when the licence and notice
# its downloads carry are not the repo's LICENSE and NOTICE.md as they are now. It needs nothing but
# the MANIFEST beside it, so it runs from the project's own tools/download/ with no other checkout.
#   check.sh <project folder>      the folder that holds project.json
# resource.json is not compared: a gateway or a generator restamps it.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
to="${1:?usage: check.sh <project folder>}"
[ -f "$to/project.json" ] || { echo "check.sh: no project.json in $to" >&2; exit 2; }
bad=0
while read -r sum path; do
	case $path in
		project/*) f="$to/${path#project/}"; [ -f "${f%/*}/resource.json" ] || { echo "check.sh: missing: ${f%/*}/resource.json" >&2; bad=1; } ;;
		*) f="$here/$path" ;;
	esac
	if [ ! -f "$f" ]; then echo "check.sh: missing: $f" >&2; bad=1
	elif [ "$(sha256sum < "$f" | cut -d' ' -f1)" != "$sum" ]; then echo "check.sh: changed since it was copied: $f" >&2; bad=1; fi
done < <(grep -v '^#' "$here/MANIFEST")
python3 "$here/notices.py" --check "$to" "$here/../.." || bad=1
[ $bad -ne 0 ] || echo "check.sh: $to has the shared download files, $(sed -n 's/^# //p' "$here/MANIFEST")"
exit $bad
