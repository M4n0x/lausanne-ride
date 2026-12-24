# The data pipeline

Everything in `public/data/` is baked from open data by the scripts in these folders. Each folder's README says what its scripts
do and why. `rebuild.sh` runs them in the right order:

```sh
pipeline/rebuild.sh ground                                   # about 4 min
pipeline/rebuild.sh city                                     # about 5 min
npm run dev &                                                # then, with the game running:
GAME_URL=http://127.0.0.1:5173 pipeline/rebuild.sh signs     # about 1 min
npm test
```

Python runs from `.venv/`; the raw downloads (surveys, OpenStreetMap, Overture, building models) go to `data-raw/`, which is not
in the repository. No browser may load the game while `ground` or `city` runs: it would read half-written files.

## Why this order

- **Ground, twice.** `walls/build.py` reads the ground of the last bake (where does it step?), and `terrain/condition_corridors.py`
  reads the walls (a street keeps its level, a wall keeps its step). After two rounds both have settled. The water mask, the
  quays, the landmarks' feet and the levels of the bridges follow the ground in each round.
- **Streets after the ground:** `roads/build_roads.py` fits the squares to it. **Markings after the streets.**
- **Houses after the ground:** their doors stand at the level of the street in front. A façade's shopfront follows the shop's sign, and a sign
  needs a façade to hang on: houses and signs are built twice.
- **Metro, squares and rail** cut stairs and platforms into the ground and stand in front of façades: after the houses.
- **Traffic, wires, props, trees, grass, in this order:** the wires hang on façades and poles, street furniture keeps clear of parked
  cars and poles, trees of street furniture, grass of trees.
- **Docks with `--spawns-only`:** without it, the docks move to other places.
- **People last:** they walk round everything above.
- **Signs once more with the game running:** `signs/raycast.mjs` looks at every sign from the street and finds the wall it really hangs on.

A change to one layer needs only that layer and those after it. A change to a wall, a bridge or a level in `terrain/survey_fixes.py`
needs all of it.
