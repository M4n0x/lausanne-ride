#!/bin/sh
# usage: run.sh <file.js>  — hand a command file to daemon.mjs and print its output
d=$(cd "$(dirname "$0")" && pwd)
rm -f "$d/out.txt"
cp "$1" "$d/cmd.tmp" && mv "$d/cmd.tmp" "$d/cmd.js"
i=0
while [ $i -lt 560 ]; do
  [ -f "$d/out.txt" ] && grep -q '^DONE' "$d/out.txt" && break
  sleep 1; i=$((i+1))
done
cat "$d/out.txt"
