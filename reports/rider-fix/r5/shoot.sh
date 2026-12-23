#!/bin/bash
# usage: shoot.sh <build dir> <out dir> [view files...]  — serves the build on 4310, shoots, stops the server
cd "$(dirname "$0")/../../.." || exit 1
B=$1; O=$2; shift 2
FILES=${@:-reports/rider-review/views.json reports/rider-review/detail.json reports/rider-review-2/play.json reports/rider-review-3/extra.json reports/rider-review-3/release.json}
node tools/static-server.mjs --root "$B" --port 4310 > /tmp/fix4-rider-server.log 2>&1 & SP=$!
sleep 1.5; mkdir -p "$O"
for f in $FILES; do node tools/shot.mjs --url "http://127.0.0.1:4310/?skipIntro&nohud" --views "$f" --outdir "$O" --size 1600x900 --wait 2500 > "$O/$(basename "$f" .json).log" 2>&1; done
kill $SP
