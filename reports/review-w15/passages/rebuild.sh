#!/bin/zsh
# Rebuild after passages.patch, from the repo root, without BLD_CACHE. Independent steps run side by side.
set -e
PY=(.venv/bin/python -I); L=$(mktemp -d); echo "logs: $L"
par() { local p=() f=0 c; for c in "$@"; do zsh -c "$c" >> $L/$(echo $c | tr -c 'a-z\n' '-' | tail -c 40).log 2>&1 & p+=($!); done; for c in $p; do wait $c || f=1; done; [ $f = 0 ] || { echo "FAILED: $*"; exit 1; } }
P=".venv/bin/python -I"; Q=".venv/bin/python"
buildings() {
  BLD_JOBS=12 $PY pipeline/buildings/build.py > $L/build.log 2>&1
  par "$P pipeline/buildings/roofs.py" \
      "node pipeline/buildings/encode.mjs && $P pipeline/buildings/collider_patch.py && node pipeline/buildings/deck_cuts.mjs && node pipeline/buildings/shopfronts.mjs"
}
buildings
par "$P pipeline/signs/build.py"
buildings                                   # again: shops and awnings follow the signs
par "$P pipeline/signs/build.py"
par "node pipeline/buildings/shopfronts.mjs"
par "$Q pipeline/metro/build.py" "node pipeline/hero-flon/build.mjs" "node pipeline/hero-palud/build.mjs" "node pipeline/hero-stfrancois/build.mjs" \
    "node pipeline/hero-lakeside/build.mjs" "node pipeline/boats/build.mjs" "$Q pipeline/rail/build.py && $Q pipeline/rail/deck_check.py"
par "$P pipeline/traffic/build_traffic.py && $P pipeline/traffic/build_wires.py" "$Q pipeline/props/build.py"
par "$Q pipeline/trees/green.py && node pipeline/trees/build.mjs"
par "$P pipeline/grass/build_mask.py"
par "node pipeline/traffic/validate.mjs"    # parked cars, after everything that stands in their way
node pipeline/people/obstacles.mjs > data-raw/people/obstacles.json
par "$Q pipeline/people/build.py"
node tools/ghost-walls.mjs | head -1        # expected: 2 ghost walls, 10 invisible walls
