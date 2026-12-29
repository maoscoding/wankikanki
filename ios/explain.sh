#!/bin/sh
# Runs a command. If it fails, its errors go on the run's summary page on GitHub, which
# anyone can read without signing in.
out=$(mktemp)
"$@" > "$out" 2>&1
code=$?
cat "$out"
if [ $code -ne 0 ]; then
  { grep 'error:' "$out" | head -20; echo '...'; tail -n 15 "$out"; } | sed 's/%/%25/g' | awk 'BEGIN { printf "::error::" } { printf "%s%%0A", $0 } END { print "" }'
fi
exit $code
