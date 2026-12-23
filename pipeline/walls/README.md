# Retaining walls (Wave 9, cliffs w15)

`build.py` → `public/data/walls/walls.json.gz` (~90 KB), drawn by `src/world/walls/` (2 merged meshes: stone
ashlar and grey concrete, both weathered in `material.js`: damp streaks, moss, pour joints, drain holes, ivy) with
colliders in `src/world/walls/colliders.js`. Concrete uses the CC0 set `road-concrete` (`public/data/materials/`) at
2.6 m per repeat, two shutter boards. `src/world/walls/cut.js` cuts the ground along every wall's face.

Sources: OSM `barrier=retaining_wall` (low side read from the DTM), way-edge banks (`bank`, ground rises
> 1.6 m beyond a rideable way) and drops (`drop`, falls > 1.8 m; carries a 1 m parapet), hand-placed
`SPOTS` (Beau-Rivage), and road tunnel portals. No wall point stands on a riding surface (+0.3 m), in a
building, on a bridge deck, in a dock keep-out or at the lake (`test/walls.test.js`). None stands where a metro
train passes in the open either (w14, `on_metro`): a road or path beside the line gets its parapet between its own
edge and the trains (`edge_walls`).

**Cliffs (w15, `cliffs.py`).** Most walls are in no map, but the survey shows them as a step between two vertices of
the 2 m grid. `trace()` finds the line of steepest descent of each step between the grid's vertices, takes the grid's
staircase out of it and straightens it into wall pieces with corners; checked against the aerial photo it lies within
a few decimetres of the real wall. `cliff_walls()` keeps the pieces that are steps (> 2 m, most of the rise within
1.3 m of the line) and stand in no way or building, joins loose ends, and gives them the parapet of the
way-edge drop they replace. Way-edge banks and drops within 4.5 m of a cliff wall go: they stood at a fixed distance
from the way, up to 3 m off. Before this, those steps were drawn as rows of ground pyramids.
- `g: 1`: a building's façade stands on the step (a building without a footprint, such as the Montbenon car park): the
  ground is cut 0.3 m behind the façade and no wall is drawn.
- **Beside a way** (`beside_ways`): the wall moves off its step, at most `CLIFF_MOVE`, until the ways above it lie on
  its high side and those below on its low side. Two ways that leave no room between them lose at most half of
  `CLIFF_PINCH` each. Where a way crosses the step there is no wall, except under a bridge.
- **Under the end of a bridge** the step is the abutment: the wall stops `DECK_THICK` below the deck (`deck_level`).
- **In a square** only a step of `CLIFF_SQUARE` or more gets a wall (the plaza over the shops at Place de l'Europe).
- `MAX_H` is 14 m (was 6): the top is read close behind the face, so only a real step gets a tall wall.
- `NOT_WALLS`: slopes that look like a wall in the survey but have none (Escaliers du Marché).

Order (terrain stage 12 makes the ground step under the walls; walls read the ground of the previous bake, so when
walls or bridge decks change run the whole order twice, then `pipeline/roads/build_roads.py --bridges-only`):

```sh
.venv/bin/python pipeline/walls/build.py                    # lines + heights
.venv/bin/python pipeline/terrain/condition_corridors.py    # stage 12 reads the lines
.venv/bin/python pipeline/walls/build.py --heights          # keep the lines, re-sample heights
.venv/bin/python pipeline/water/build_quays.py && .venv/bin/python pipeline/landmarks/build.py
```

Sports pitches for the ground shader: `.venv/bin/python pipeline/ground/build_pitches.py` →
`public/data/terrain/pitches.json` (OSM leisure=pitch / track as oriented rectangles).
