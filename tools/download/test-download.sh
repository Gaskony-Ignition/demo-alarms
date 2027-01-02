#!/usr/bin/env bash
# Brings up the two throwaway gateways test-download.js needs, writes their credentials to a private file and runs
# a project's own suite, which calls testDownload(). Takes both gateways down again, whatever happens.
#   test-download.sh <suite.js> [args for it]
# MODLS="a.modl b.modl"   the modules the project's README lists that are not in the stock image, installed on both first
# RIG=<path>              a stand-in for the workspace's tools/rig
set -euo pipefail
d="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
while [ "$d" != / ] && [ ! -f "$d/modules/import-project.js" ]; do d=$(dirname "$d"); done
export IGNITION_WORKSPACE="${IGNITION_WORKSPACE:-$d}"
[ -f "$IGNITION_WORKSPACE/modules/import-project.js" ] || { echo "test-download: modules/import-project.js not found above this folder; run it from the Ignition-Work workspace" >&2; exit 2; }
export IGNITION_TOOLKIT="${IGNITION_TOOLKIT:-/Home-Claude/ignition-claude-toolkit}"
export NODE_PATH="$IGNITION_TOOLKIT/plugins/ignition/skills/verify-view/tool/node_modules${NODE_PATH:+:$NODE_PATH}"
export RIG="${RIG:-$IGNITION_WORKSPACE/tools/rig}"
tmp=$(mktemp -d)
names="dl-from-$$ dl-to-$$"
trap 'rm -rf "$tmp"; for n in $names; do "$RIG" down "$n" >/dev/null 2>&1 || true; done' EXIT
pids=
for n in $names; do "$RIG" up "$n" --wait 300 > "$tmp/$n" & pids="$pids $!"; done
for p in $pids; do wait "$p"; done
(umask 077; : > "$tmp/creds")
s=rig
for n in $names; do
	# shellcheck disable=SC2086
	[ -z "${MODLS:-}" ] || "$RIG" modl "$n" $MODLS
	{ echo "$s.url=$(sed -n 's/.*(direct \([^)]*\)).*/\1/p' "$tmp/$n")"
	  echo "$s.user=admin"; echo "$s.password=$("$RIG" pass "$n")"
	  echo "$s.signin.user=download_test"
	  echo "$s.signin.password=A1-$(openssl rand -hex 12)!z"; } >> "$tmp/creds"
	# where each gateway runs, so the test can read its log: "<rig> <container>"
	export "DOWNLOAD_AT_$s=$(sed -n 's/^name=[^ ]* rig=\([a-z]*\) .*/\1/p' "$tmp/$n") rig-$n"
	s=rig2
done
export IGNITION_SCAN_CREDS="$tmp/creds"
node "$@"
