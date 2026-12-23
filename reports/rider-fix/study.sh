#!/bin/sh
# usage: reports/rider-fix/study.sh <tag> [views.json]  → reports/rider-fix/study/<tag>/*.png + <tag>.png sheet
cd "$(dirname "$0")/../.." || exit 1
V=${2:-reports/rider-fix/study.json}
node tools/shot.mjs --url "http://127.0.0.1:5241/?skipIntro&nohud" --views "$V" --outdir reports/rider-fix/study/$1 --size 1600x900 > reports/rider-fix/study/$1.log 2>&1
grep -E "pageerror|view eval" reports/rider-fix/study/$1.log | head -5
.venv/bin/python tools/contact-sheet.py reports/rider-fix/study/$1.png 3 640 reports/rider-fix/study/$1/*.png > /dev/null
