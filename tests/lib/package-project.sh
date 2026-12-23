#!/usr/bin/env bash
# A stand-in for the shared packaging library that package.sh sources from a
# workspace which is not in this repository (modules/package-project.sh).
#
# It exists so that package.sh itself - the repo's own build, including its Edge
# substitution - can be run and tested from a bare checkout. It implements only
# what package.sh uses: argument parsing (--release [X.Y.Z], --skip-*-check),
# RELEASE / VERSION, a staged copy of project/, the pkg_prebuild, pkg_stamp and
# pkg_postbuild hooks, and pkg_zip (a zip whose root is the project folder, with
# directory entries). It does NOT run the readme, a11y and lint gates the real
# library runs (PKG_GATES); the lint gate is run separately by
# tool-standards/gate/lint-gate.sh.
#
# tests/lib/build.sh copies the repo beside this file so that package.sh finds it
# by walking up from its own folder, exactly as it does in the workspace.
RELEASE=""
VERSION=""
while [ $# -gt 0 ]; do
  case "$1" in
    --release) RELEASE=1; if [ $# -gt 1 ] && [[ "$2" != --* ]]; then VERSION="$2"; shift; fi ;;
    --skip-*-check) ;;
    *) echo "package: unknown argument $1" >&2; exit 2 ;;
  esac
  shift
done
if [ -n "$RELEASE" ] && [ -z "$VERSION" ]; then
  VERSION=$(git -C "$HERE" describe --tags --exact-match 2>/dev/null | sed 's/^v//') || true
  [ -n "$VERSION" ] || { echo "package: --release needs a version or a tag on HEAD" >&2; exit 2; }
fi

cd "$HERE"
pkg_prebuild

pkg_zip() {  # pkg_zip <stage dir> <base name>
  local out="$HERE/dist/$2${VERSION:+-v$VERSION}.zip"
  mkdir -p "$HERE/dist"; rm -f "$out"
  (cd "$1" && zip -qr "$out" .)
  echo "--> $out"
}

STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT
cp -a "$HERE/project" "$STAGE/std"
cp -a "$HERE/project" "$STAGE/edge"
pkg_stamp "$STAGE/std"
pkg_zip "$STAGE/std" "$PKG_NAME"
pkg_postbuild "$STAGE/edge"
