# Retaining walls (Wave 9, cliffs w15)

`build.py` → `public/data/walls/walls.json.gz` (~90 KB), drawn by `src/world/walls/` (2 merged meshes: stone
ashlar and grey concrete, both weathered in `material.js`: damp streaks, moss, pour joints, drain holes, ivy) with
colliders in `src/world/walls/colliders.js`. Concrete uses the CC0 set `road-concrete` (`public/data/materials/`) at
2.6 m per repeat, two shutter boards. `src/world/walls/cut.js` cuts the ground along every wall's face.

Sources: OSM `barrier=retaining_wall` (low side read from the DTM), way-edge banks (`bank`, ground rises
> 1.6 m beyond a rideable way) and drops (`drop`, falls > 1.8 m; carries a 1 m parapet), hand-placed
`SPOTS` (Beau-Rivage), and road tunnel portals. No wall point stands on a riding surface (+0.3 m), in a
building, on a bridge deck, in a dock keep-out or at the lake, where the water layer draws the quay's wall (`at_quay`,
`test/walls.test.js`). None stands where a metro
train passes in the open either (w14, `on_metro`): a road or path beside the line gets its parapet between its own
edge and the trains (`edge_walls`).

**Only on a real step (w15, `real_step`).** On the 2 m grid a steep bank beside a path looks like a wall. The 0.5 m
bare-earth survey (`pipeline/terrain/surface.py`, `bare`) tells them apart: a wall is a step of a metre or more within half
a metre, a bank is a slope, also under trees. Way-edge walls and wing walls stand only where there is such a step within
3 m. That took away 14 of 37 km of wall: long concrete walls in parks and along paths that are grass slopes in reality.

**Cliffs (w15, `cliffs.py`).** Most walls are in no map, but the survey shows them as a step between two vertices of
the 2 m grid. `trace()` finds the line of steepest descent of each step between the grid's vertices, takes the grid's
staircase out of it and straightens it into wall pieces with corners; checked against the aerial photo it lies within
a few decimetres of the real wall. `cliff_walls()` keeps the pieces that are steps (> 2 m, most of the rise
within 1.3 m of the line, or `CLIFF_FACE` m of it where the half-metre survey shows a sheer face) and stand in no way or building, joins loose ends, and gives them the parapet of the
way-edge drop they replace. Way-edge banks and drops within 4.5 m of a cliff wall go: they stood at a fixed distance
from the way, up to 3 m off. Before this, those steps were drawn as rows of ground pyramids.
- `g: 1`: a building's façade stands on the step (a building without a footprint, such as the Montbenon car park): the
  ground is cut 0.3 m behind the façade, and the wall is drawn there in plain concrete. One sees it wherever the façade ends
  above the ground or has a gap; without it, a quarter of these 790 m was a hole one could look through.
- **Beside a way** (`beside_ways`): the wall moves off its step, at most `CLIFF_MOVE`, until the ways above it lie on
  its high side and those below on its low side. Two ways that leave no room between them lose at most half of
  `CLIFF_PINCH` each. Where a way crosses the step there is no wall, except under a bridge.
- **Under the end of a bridge** the step is the abutment: the wall stops `DECK_THICK` below the deck (`deck_level`).
- **In a square** only a step of `CLIFF_SQUARE` or more gets a wall (the plaza over the shops at Place de l'Europe).
- `MAX_H` is 14 m (was 6): the top is read close behind the face, so only a real step gets a tall wall.
- `NOT_WALLS`: slopes that look like a wall in the survey but have none (Escaliers du Marché).

**Beside measured streets (`street_walls()`, w18).** Way-edge walls stood at a fixed distance from the line of the way: half of them
0.9 m or more off the step they stand for. Along a street with measured kerbs (`e` in roads.json) the step is read from the 0.5 m
surveys, from `STREET_CLEAR` outside the kerb or the pavement to `STREET_REACH` m further; `along_step()` finds the line that follows it
with the fewest bends. Ids `street-<way>l` / `r`; `drop` where the street is above, `osm` where the ground beyond is. A mapped wall within
2.2 m of one gives way to it; one on the street's edge or up to `EDGE_IN` inside it moves just outside (`beside_street`: maps are a metre off,
the kerb is measured). A sidewalk drawn as a way of its own on such a pavement (`own_line`) gets no wall of its own.
These walls and the sidewalks do not wait for each other: `fit_sidewalks()` in `pipeline/roads/street.py` ignores `street-...` walls, which stand
behind the pavement anyway. (While both gave way to the other, a wall came and went with every rebuild.) Beside a path at least 3.2 m wide a mapped
wall may stand `MAPPED_CLEAR` m from its edge: the concrete wall along the cycle path by the railway.
- No point of a street's wall stands on the surface of a way: it moves out by up to `OFF_MOST` (`off_edges`), else it goes. No wall beside
  a pit that is filled today (`laid_anew`). A mapped wall may run along a house at `MAPPED_FP`, a street's at `STREET_FP`.
- **Holes (`joined()`).** Two pieces of a wall up to `HOLE_SPAN` apart become one, unless a way leads through (`passable`): a house's corner or the
  edge of a path had cost them a point or two. 194 holes; each was a place where the ground stepped down inside a pavement.
- **The foot.** The game takes base + 0.4 m for the ground in front of a wall and lowers what stands over it there. The base used to come from
  the lowest ground nearby, so a pavement that climbs along its wall was pulled down by up to a metre. Now it is the ground at that very point;
  the base only goes deeper where the ground beside it is lower still.
- **What has walls of its own keeps them alone:** no street wall in front of a tunnel's opening (`before_mouth`), no wall read from the survey
  along the edge of an open stair or ramp to the m2 (`off_metro_wells`; the pits are metro.json `stairwells`, so a new layout of the
  entrances needs `rebuild.sh ground` after `city`). The ramp at Jordils had a wall of 44 m in it, which stopped the bicycle.

**Placed by hand (`SPOT_DROPS`, `SPOTS`).** Walls the survey shows but `cliffs.py` cannot place: the trenches of the ramps and
the slip road into the Tunnel de Chauderon, the railway's wall along the Chemin du Treyblanc, the garage ramp at Montbenon, the curved wall beside the Tunnel de la Barre, the
terrace of the Place de la Riponne with the walls round its north arm, whose edges run closer to the paths than the rule above
allows and the open stair through it, the sidewalk of the Grand-Pont above the Place de l'Europe, the wall along the Escaliers
des Grandes-Roches below the Pont Bessières, the way down to the subway at Place Chauderon, the two walls beside the stair
below the Avenue Benjamin-Constant and those round the two garage ramps in its sidewalk, the two beside the upper mouth of the
Tunnel de la Fraisse, and the terrace over the Montbenon car park, right behind the building's façade. Their lines are read
off the 0.5 m surveys, those in `FINE` take their heights from there too (`SPOT_TOP`: where the survey cannot say how high; `SPOT_BACK`: where another wall stands right behind).
`MOVED`: mapped walls that one of them replaces. Those in `EXACT` take their heights right at the face, keep standing where the smoothed ground
hardly steps, and no detected wall may stand beside them. `pipeline/terrain/fixed_walls.py` reads them back, so the paths on
both sides keep their own level.

**Levels given by hand (`LEVELS`, w17).** (ground at the foot, ground at the top) of a hand-placed wall: `None` = read from the
survey, a number, or one per point of its line. For walls no survey shows: built since, a street on a vault, a stair in a
cutting. The low side of such a line is on its right.

**Abutments (`abutments()`, w17).** Under each end of a bridge where one gets on from the ground stands a wall across the whole
deck, right up to its underside, and the ground is cut along it: the street is level up to the joint. They are `osm` walls with
`u: 1` and no coping; the street runs on over their top (`FLUSH`, 12 cm). Those in `UNDER` are placed by hand. An end over a drop
of less than `ABUTMENT` (0.3 m), or one nobody gets on at (at a house, over a slope), has none. Beside a small one (`LOW_ABUTMENT`
in `src/world/walls/cut.js`, 4 m) the bank keeps its slope: a vertical cut past the end of the wall was a dark notch.

**Parapets the survey shows (`surveyed_parapet`, w17).** A crest 0.5-1.7 m over the level ground behind a drop of 2.5 m or more,
beside a way, makes a found wall a `drop`: it gets its parapet even where no way-edge rule asks for one.

**In the lake.** The lake's bed is drawn 2.5 m under the surface, so a wall whose foot lies below the lake's level is drawn down to
it (`BED` in `src/world/walls/index.js`), and so is the ground cut at its face (`src/world/terrain/geometry.js`).

**Which height at the face (`src/world/walls/cut.js`).** A 2 m cell that a wall runs through is cut in pieces, and each piece
takes its height at the face from the grid's corners on its own side. Where two walls meet in one cell, or a wall ends
beside a tunnel mouth, a corner on that side can still stand on the other level; it made spikes of several metres in front of
mouths, and moving the wall by 10 cm changed them. `carried()` therefore gives two answers: from all corners on the side, and from
those that stand on that side's level of the wall. `settle()` takes the second only where the first is more than `OTHER` (1.5 m) off the piece's own
corners and the second fits at least 1 m better; choosing it everywhere opened small cracks between neighbouring cells.
Over a headwall the ground behind may stand more than `CLIFF` (4 m) above the wall's top: that is the hill.

**Tall steps.** `MAX_H` caps a wall where the hill goes on climbing behind it. Where the ground behind the face is level
(`LEVEL`), all of the step is wall, up to `MAX_H_LEVEL`: the front of the car park under the Montbenon terrace is 19 m high.

**Tunnels (w15).** Nothing is dug for a tunnel, so whatever lies on top of it stays where it is. The ground is cut along the
headwall like along any wall (`src/world/walls/cut.js`), and the ground shader leaves it out inside the tunnel. In front of a
mouth it also leaves out steep ground: the ground's own step within 15 cm of the headwall, and more than 120 m from the camera
the coarse grid's slope through the opening too (near by, the ground is cut exactly and such a slope is the bank beside the mouth). Behind the opening of a headwall the ground
is the hill on top of the tunnel (`over` in `cut.js`): a corner of the grid that lies lower there pulled the paving down through it.
Where the street in front lies higher than the tunnel's floor, a riser closes the step (`src/world/walls/index.js`).
- `k: portal` is a headwall: `open` [width, height], `y0` the road's level in the mouth, `top`.
- `k: barrel` is a tunnel one can ride through: floor and ceiling at every point of `p`, up to `BARREL_MAX` (250 m) long. At a
  branch underground it goes on along the straightest way (`ahead`); sharp corners become arcs (`rounded`). A slip road that
  joins underground is a barrel of its own (`into`), level with the tunnel as long as the two are one room. Its headwalls have
  `thru: 1`. Open: Barre, Fraisse, Avenue d'Ouchy, Chauderon with its slip road, the way to the car park under Montbenon.
- A tunnel is 1 m wider than its road, except those in `WIDE`: a pavement runs through the Tunnel de la Fraisse too, and beside
  it a passage for pedestrians has an opening of its own. Two mouths side by side share one headwall (`flush()`).
- A mouth that stays closed shows the first `d` metres (`RECESS`, at most 8) of its tunnel and a red and white barrier. Its
  opening is no higher than what lies on top allows.
- **Subways** for pedestrians get no headwall (most start in a stairwell or a building), except those in `FOOT_MOUTHS`. One with
  both its ends there is open to ride through (the passage beside the Tunnel de la Fraisse; w17: the one that takes the
  Escaliers du Marché under the Rue Pierre-Viret, whose street had sunk to it). `RAILED`: a street runs right over the mouth, its
  parapet goes on above the headwall (`par: 1`) and the walls beside the mouth are placed by hand.
- **Wing walls** stand only on a real step (`real_step`, `WING_REACH`): both at the east mouth of the Barre held up earth
  that is not there. **Corner pieces** (`corners()`, ids `corner-…`) join a headwall to the next wall where the survey
  shows a step between them; the hill came down in a fin there, with a hole at its foot.

**Shadows.** A wall is a shell with nothing in it, and the shadow map lets light through the first centimetres of a surface: thin
bright lines ran along the foot of walls and the edges of tunnels. A second sheet inside each wall, headwall and tunnel (`CORE`,
`SKIN` in `src/world/walls/index.js`) goes into the shadow map only.

Order: terrain stage 12 makes the ground step under the walls, and walls read the ground of the previous bake. So when walls or
bridge decks change, run the whole order twice: `pipeline/rebuild.sh ground`. After a small change to the ground alone,
`pipeline/walls/build.py --heights` keeps the lines and samples the heights again.

Sports pitches for the ground shader: `.venv/bin/python pipeline/ground/build_pitches.py` →
`public/data/terrain/pitches.json` (OSM leisure=pitch / track as oriented rectangles).

Underpass stairs (w15): `build.py --wells` only takes the walls round their pits out of the shipped file (a full build
moves other walls a little). Their places are kept in `gone`: a wall's stone, stains and ivy hang on its number.

Low walls and fences that OSM maps along a retaining wall are the same wall: `pipeline/props/build.py` leaves them out
(`is_retaining`).

To look for holes at the mouths, and anywhere else: `node tools/hole-scan.mjs --url <server> --out <dir>` rides every way
with the sky painted magenta.
