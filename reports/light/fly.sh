#!/bin/sh
# usage: reports/light/fly.sh <outdir> [extra url params]  → flyover t=0,8,20,24,28
cd "$(dirname "$0")/../.."
node tools/shot.mjs --url "http://127.0.0.1:5250/?nohud$2" --size 1600x900 --views reports/light/views-fly.json --outdir "$1" 2>&1 | grep -E '"errors"' -A2 | head -3
