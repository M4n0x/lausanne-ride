#!/usr/bin/env bash
# Rebuilds the baked data in public/data, in the order the layers need each other (pipeline/README.md says why).
#   pipeline/rebuild.sh ground   walls, ground, water, bridges (twice), then streets, squares and markings; about 4 min
#   pipeline/rebuild.sh city     everything that stands on the ground, from the buildings to the people; about 5 min
#   pipeline/rebuild.sh signs    the signs once more, on the walls players see; needs the game running at $GAME_URL
# A change to the ground needs all three. Nothing may load the game during the first two. Logs: $LOG.
set -u
export PYTHONHASHSEED=0     # sets of names in the same order in every run
cd "$(dirname "$0")/.." || exit 1
LOG=${LOG:-${TMPDIR:-/tmp}/ca-monte-rebuild}; mkdir -p "$LOG"; rm -f "$LOG/failed"
PY=.venv/bin/python; T0=$SECONDS
say() { echo "=== $1 ($((SECONDS - T0)) s)"; }
run() { # run <name> <command…>: quiet, unless it fails
  local n=$1; shift
  "$@" > "$LOG/$n.log" 2>&1 || { echo "FAILED $n"; tail -8 "$LOG/$n.log"; echo "$n" >> "$LOG/failed"; return 1; }
}

ground() {
  run start $PY -W ignore pipeline/terrain/start.py   # always from the survey and the houses of terrain/start/, whatever the last run left
  run mask0 $PY pipeline/water/build_mask.py && run quays0 $PY pipeline/water/build_quays.py
  run roads0 $PY pipeline/roads/build_roads.py
  run stairs $PY -W ignore pipeline/stairs/build.py   # open flights: ground, walls and paving are cut along them
  run metro0 $PY pipeline/metro/build.py               # the ground follows the m2's bed: measured levels must be in the tracks before it is made
  for n in 1 2; do            # walls read the ground of the last bake and the ground reads the walls: twice
    say "ground $n"
    run walls$n $PY pipeline/walls/build.py; run heroes$n node pipeline/heroes/build.mjs   # (its parapets give way to the walls)
    run bake$n $PY pipeline/terrain/condition_corridors.py
    run mask$n $PY pipeline/water/build_mask.py
    run quays$n $PY pipeline/water/build_quays.py & run landmarks$n $PY pipeline/landmarks/build.py & wait
    run fetch$n $PY -I pipeline/water/build_fetch.py
    run bridges$n $PY pipeline/roads/build_roads.py --bridges-only
  done
  say "streets, squares, markings"
  run roads $PY pipeline/roads/build_roads.py && run markings $PY pipeline/roads/markings.py && run paintEnds node pipeline/roads/paint_ends.mjs
}

shells() { # houses with doors at street level, roofs, colliders
  run buildings env BLD_JOBS="${BLD_JOBS:-12}" $PY -I pipeline/buildings/build.py
  run roofs $PY -I pipeline/buildings/roofs.py &
  { run encode node pipeline/buildings/encode.mjs && run colliders $PY -I pipeline/buildings/collider_patch.py &&
    run deckcuts node pipeline/buildings/deck_cuts.mjs && run shopfronts node pipeline/buildings/shopfronts.mjs; } &
  wait
}

models() { for h in hero-flon hero-gare hero-ouchy hero-palud hero-stfrancois hero-lakeside; do run $h node pipeline/$h/build.mjs & done; wait; }

city() {
  run pitches $PY pipeline/ground/build_pitches.py       # sports grounds: the map, with what pitch_fixes.py knows better
  run coverbase node pipeline/cover/install.mjs --base   # what is lawn and what is paved: a house door opens on to paved ground where it can
  for n in 1 2; do            # shopfronts follow the signs, signs hang on the houses: twice
    say "buildings $n"; shells; models; run signs$n $PY -I pipeline/signs/build.py   # (the signs read what the hand-made models hide)
  done
  run shopfronts node pipeline/buildings/shopfronts.mjs
  run holds node pipeline/buildings/holds.mjs           # what is drawn of a house outside its rings stops a rider too (after the models: what they replace needs none)
  say "metro, squares, rail"
  run metro $PY pipeline/metro/build.py &
  run shore $PY -I pipeline/shore/build.py &   # piers, stones, coping, basins, measured by hand (before boats and props)
  run boats node pipeline/boats/build.mjs &
  { run rail $PY pipeline/rail/build.py && run deckcheck $PY pipeline/rail/deck_check.py; } &
  wait
  run hero-gare node pipeline/hero-gare/build.mjs       # (on the platforms as they are now)
  run subways $PY -W ignore pipeline/subways/build.py   # their ends: stairs, walls, cuts of the metro (before the props and the people)
  run wellposts node pipeline/buildings/well_posts.mjs
  say "traffic, props, trees"
  run traffic $PY -I pipeline/traffic/build_traffic.py && run wires $PY -I pipeline/traffic/build_wires.py
  run docks0 node pipeline/docks/build.mjs --spawns-only   # (props keep clear of the bikes, and the bikes of the props)
  run venues node pipeline/signs/venues.mjs                # terraces of the known cafés: props and guests follow them
  run cover node pipeline/cover/install.mjs   # the measured outlines of lawns, beds, gravel ..., and the paths to the house doors (on the trees and hedges of the last run)
  run paved0 node pipeline/grass/paved.mjs && run grass0 $PY pipeline/grass/build_mask.py   # props keep clear of the hedges, and the hedges of the fences (below)
  run props $PY pipeline/props/build.py
  run trees node pipeline/trees/build.mjs
  run belt node pipeline/horizon/belt.mjs      # the land round the map: no tree at the edge stands there twice
  run paved node pipeline/grass/paved.mjs && run grass $PY pipeline/grass/build_mask.py   # no blade of grass on a street
  run bushes node pipeline/trees/bushes.mjs    # after trees and hedges: they keep clear of both
  run guards node pipeline/props/guards.mjs    # railings along every edge over a drop that has none yet (after all that stands on the ground, before the people)
  run lanes node pipeline/traffic/clear_lanes.mjs
  run validate node pipeline/traffic/validate.mjs & run docks node pipeline/docks/build.mjs --spawns-only & wait
  run motos node pipeline/traffic/motos.mjs    # scooters and motorbikes: clear of the cars, all props, trees and the docks; people walk round them
  run pits node pipeline/trees/pits.mjs        # the openings in the paving round the trunks: after all that stands beside them
  say "people"
  node pipeline/people/obstacles.mjs > data-raw/people/obstacles.json 2> "$LOG/obstacles.log" || { echo "FAILED obstacles"; echo obstacles >> "$LOG/failed"; }
  run people $PY pipeline/people/build.py
  run ghosts node tools/ghost-walls.mjs; head -1 "$LOG/ghosts.log"
}

signs() {
  say "signs on the walls players see"
  run signs0 $PY -I pipeline/signs/build.py    # with the models as they are now: which walls they replace, where to measure on them
  run raycast env GAME_URL="${GAME_URL:-http://127.0.0.1:5173}" node pipeline/signs/raycast.mjs --probe --all &&
    run signs $PY -I pipeline/signs/build.py && run shopfronts node pipeline/buildings/shopfronts.mjs
}

case ${1:-} in
  ground | city | signs) "$1" ;;
  *) sed -n '2,6p' "$0"; exit 2 ;;
esac
say "done"
[ ! -f "$LOG/failed" ]
