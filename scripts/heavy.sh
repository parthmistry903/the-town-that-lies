#!/bin/bash
# One heavy job at a time on this 8 GB Mac, across both chats and all their helpers.
# Usage: bash scripts/heavy.sh <command> [args...]
LOCK="/tmp/town-that-lies-heavy.lock"
while ! mkdir "$LOCK" 2>/dev/null; do
  pid=$(cat "$LOCK/pid" 2>/dev/null)
  # The owner died without cleaning up: take the lock over.
  if [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; then rm -f "$LOCK/pid"; rmdir "$LOCK" 2>/dev/null; continue; fi
  sleep 0.5
done
echo $$ > "$LOCK/pid"
trap 'rm -f "$LOCK/pid"; rmdir "$LOCK" 2>/dev/null' EXIT
trap 'exit 130' INT TERM
"$@"
