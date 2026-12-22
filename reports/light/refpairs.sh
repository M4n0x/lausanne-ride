#!/bin/sh
# usage: reports/light/refpairs.sh <step>  → reports/light/<step>/ref/*.png + reports/light/<step>/pairs-*.png
cd "$(dirname "$0")/../.."
D=reports/light/$1
node tools/shot.mjs --url "http://127.0.0.1:5250/?skipIntro&nohud$2" --views reports/realism/ref-views-fov.json --outdir $D/ref --size 1600x1067 2>&1 | grep -E '"errors"' -A2 | head -3
.venv/bin/python tools/ref-pairs.py $D/ref $D/pairs-lake.png from-lake-1 from-lake-2 from-lake-3 ouchy-1
.venv/bin/python tools/ref-pairs.py $D/ref $D/pairs-old.png palud-1 escaliers-1 cathedral-south-1 st-francois-1
.venv/bin/python tools/ref-pairs.py $D/ref $D/pairs-misc.png gare-1 flon-1 grand-pont-1 navigation-1
