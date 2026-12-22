#!/bin/bash
# Types, lint and unit tests, all at the same time. Prints details only for what failed.
cd "$(dirname "$0")/.." || exit 1
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
run() {
  local name=$1
  shift
  if "$@" >"$out/$name" 2>&1; then echo "ok    $name"; else
    echo "FAIL  $name"
    tail -60 "$out/$name"
    return 1
  fi
}
run types ./node_modules/.bin/tsc --noEmit & a=$!
run lint ./node_modules/.bin/biome check . & b=$!
run unit ./node_modules/.bin/vitest run & c=$!
# The live server has its own types, because it does not run in a browser.
if [ -f worker/tsconfig.json ]; then run worker ./node_modules/.bin/tsc --noEmit -p worker/tsconfig.json; else true; fi & d=$!
failed=0
wait $a || failed=1
wait $b || failed=1
wait $c || failed=1
wait $d || failed=1
exit $failed
