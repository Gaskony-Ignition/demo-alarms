#!/usr/bin/env bash
# Throwaway gateways in Docker on this machine, for the suites that bring up their own (download, edge-download, upgrade).
# It takes the same commands as the rig tool tools/download/test-download.sh expects, and nothing more.
#
#   rig.sh up <name> [--edition standard|edge] [--wait seconds]   prints: name=<name> rig=local (direct <url>)
#   rig.sh pass <name>             the generated Administrator password (the user is admin)
#   rig.sh sh --rig local <cmd>    run a shell command where the gateways run
#   rig.sh down <name>             remove it and its data
#
# The container is rig-<name>. IGN_IMAGE names another image; the default is the version docs/TESTING.md gives.
set -euo pipefail
cmd="${1:-}"; shift || true
case "$cmd" in
  up)
    name="$1"; shift; edition=standard; wait=300
    while [ $# -gt 0 ]; do case "$1" in --edition) edition="$2"; shift ;; --wait) wait="$2"; shift ;; *) echo "rig.sh: unknown $1" >&2; exit 2 ;; esac; shift; done
    # a free port picked here, not by Docker, which would pick another one when the container restarts
    port=$(python3 -I -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')
    # the password goes in through the environment, so it is never on a command line
    GATEWAY_ADMIN_PASSWORD="$(openssl rand -hex 12)" docker run -d --name "rig-$name" -p "127.0.0.1:$port:8088" -e ACCEPT_IGNITION_EULA=Y \
      -e GATEWAY_ADMIN_USERNAME=admin -e GATEWAY_ADMIN_PASSWORD -e IGNITION_EDITION="$edition" \
      "${IGN_IMAGE:-inductiveautomation/ignition:8.3.11}" -m 1024 -- -Dignition.python3.autodownload=false >/dev/null
    url="http://localhost:$port"
    for ((end = SECONDS + wait; SECONDS < end;)); do
      curl -s -m 3 "$url/StatusPing" | grep -q RUNNING && { node "$(dirname "$0")/../../tools/dismiss-quickstart.js" "$url" >&2; echo "name=$name rig=local (direct $url)"; exit 0; }
      sleep 1
    done
    echo "rig.sh: $name did not start in $wait s" >&2; exit 1 ;;
  pass) docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "rig-$1" | sed -n 's/^GATEWAY_ADMIN_PASSWORD=//p' ;;
  sh) [ "$1" = --rig ] && shift 2; bash -c "$1" ;;
  down) docker rm -f -v "rig-$1" ;;
  *) echo "usage: rig.sh up|pass|sh|down" >&2; exit 2 ;;
esac
