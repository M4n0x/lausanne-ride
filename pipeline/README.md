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
  quays, the landmarks' feet and the levels of the bridges follow the ground in each round. The first step (`terrain/start.py`) puts back the
  survey, takes the walls away, and lays out one fixed state of the houses, bike stations, parked cars and trees (`terrain/start/`), so that the
  same sources give the same ground, whatever the last run left. A changed house goes in there with `start.py --take x,z,metres`. A third round changes no more
  than it betters (steps, feet of walls: within 1 %).
- **Open stairs before the walls** (`stairs/build.py`): walls leave their openings, the ground beside them takes the level of each side, squares
  keep whole there because the game parts them. New ways of stairs, or moved ones: first `stairs/survey.py` (needs the laser points).
- **Streets after the ground:** `roads/build_roads.py` fits the squares to it. **Markings after the streets.**
- **Houses after the ground:** their doors stand at the level of the street in front. A façade's shopfront follows the shop's sign, and a sign
  needs a façade to hang on: houses and signs are built twice.
- **Metro, squares and rail** cut stairs and platforms into the ground and stand in front of façades: after the houses.
  The metro runs once before the ground as well: the ground follows the bed of the m2, and with the tracks of the last run it lay a run behind.
- **Subways after stairs, walls and metro** (`subways/build.py`): each of their ends lies at the foot of a stair, of a cut or in a wall.
- **Shore** (`shore/build.py`: piers, stones, coping, basins) before boats and props; the quays and walls read its `traced.json` directly.
- **Traffic, wires, props, trees, grass, in this order:** the wires hang on façades and poles, street furniture keeps clear of parked
  cars and poles, trees of street furniture, grass of trees. The grass step also runs once before the props: they keep clear of its hedges.
- **Lanes after everything that stands on the ground** (`traffic/clear_lanes.mjs`): where a lane of the network would run over a kerb or an island or through a pier,
  a wall or a trunk, it leads aside in a gentle curve, and past the painted bays of cars and motorbikes. `traffic/validate.mjs` after it: a car parked by guess moves out of the
  lanes, one in a measured bay stays there (only what is solid, too steep or painted out keeps a bay empty).
- **Docks with `--spawns-only`:** without it, the docks move to other places.
- **People last:** they walk round everything above, parked cars too.
- **Signs once more with the game running:** `signs/raycast.mjs` looks at every sign from the street and finds the wall it really hangs on.

A change to one layer needs only that layer and those after it. A change to a wall, a bridge or a level in `terrain/survey_fixes.py`
needs all of it.
