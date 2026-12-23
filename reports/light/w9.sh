#!/bin/sh
# usage: reports/light/w9.sh <outdir> [extra url params]  → the Wave-9 QA light poses (St-François, Av. de la Gare, Petit-Chêne, Jules-Gonin) + 12 ref views
cd "$(dirname "$0")/../.."
node tools/shot.mjs --url "http://127.0.0.1:5250/?skipIntro&nohud$2" --views reports/light/views-w9.json --outdir "$1/poses" --size 1600x900 2>&1 | grep -E '"errors"' -A2 | head -3
node tools/shot.mjs --url "http://127.0.0.1:5250/?skipIntro&nohud$2" --views reports/light/views-ref12.json --outdir "$1/ref" --size 1600x1067 >/dev/null 2>&1
