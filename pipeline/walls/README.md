# Retaining walls (Wave 9, cliffs w15)

`build.py` → `public/data/walls/walls.json.gz` (for the pipeline) and beside it `walls.pack.json.gz` (the same walls in 40 % fewer bytes, for the game:
`wall_pack.py`, `unpackWalls()` in `src/world/walls/format.js`; at most 150 KB), drawn by `src/world/walls/` (3 merged meshes: cut
blocks, squared rubble in courses and grey concrete, weathered in `material.js`: damp streaks, moss, pour joints, drain holes, small
plants, ivy) with colliders in `src/world/walls/colliders.js`. Concrete uses the CC0 set `road-concrete` (`public/data/materials/`) at
2.6 m per repeat, two shutter boards; the rubble is our own (`textures.py` → `walls-rubble`, 2.4 m). `src/world/walls/cut.js` cuts the
ground along every wall's face.

`stone.py` (last step of `build.py`) says what each wall is made of, how light it is and how green; the same for all walls that meet. By hand on the
finished file: `stone.py --put`. The surest source first:

1. `looks.json`: walls judged by eye on open street photos (Panoramax and KartaView, CC BY-SA 4.0, 2016 to 2026; no photo is in the repository). One line
   per wall: `at` (a place on it: it is found again by its name within 6 m, else by its place within 1.2 m), `what` (`rubble`, `blocks`, `concrete`,
   `render` = plaster or roughcast, `green` = covered all over, `none` = no wall to be seen on the photo: a building, a fence, or a car before it), `tone`, `red`, `blue` (its lightness over that of
   the road before it on the same photo, its red and blue over its green, `n` photos), `green` (share of the face), `date`, `sure`; `only`: it says nothing about the walls round it (new concrete between old stone walls, w30). New photo, new line.
2. `CONCRETE` and `LOOK`, by name. Many of these are judgements nobody has checked.
3. The nearest wall of `looks.json` within 100 m says stone or concrete; where there is none it is stone, 14 % of it cut blocks (19 of 138 seen).

**How often the rule (3) is right** (`stone.py --check`: each wall seen is left out, with all walls joined to it, and guessed): 77 % of 151 walls; 105 of
118 of stone, 11 of 33 of concrete. That is no better than calling every wall stone (78 %), but that would find no concrete at all. The old rule (concrete
beside roads outside the old town) found 1 of 30. Kind, height, street and the age of the nearest house were tried and say less.
The photos were taken from cars and bicycles on main streets: walls in gardens and on paths are hardly among them.

**Tone.** Rubble is 1.1 times as light as asphalt (31 walls; the middle 80 %: 0.7 to 1.8), cut blocks 0.6 (6), concrete 1.9 (7), plaster anything. Walls
nobody measured spread round `USUAL` in `src/world/walls/index.js` (1.2, 1.0, 1.4: drawn towards one another, because so few blocks and concrete walls were
measured). Two photos of one wall differ by 29 %, so a measured tone counts by its number of photos (`shade()`).
The three walls of ribbed concrete on the Avenue de Tivoli (-1110, -760) are drawn as plain concrete.

Sources: OSM `barrier=retaining_wall` (low side read from the DTM), way-edge banks (`bank`, ground rises
> 1.6 m beyond a rideable way) and drops (`drop`, falls > 1.8 m; carries a 1 m parapet), hand-placed
`SPOTS` (Beau-Rivage), and road tunnel portals. No wall point stands on a riding surface (+0.3 m), in a
building, on a bridge deck or at the lake, where the water layer draws the quay's wall (`at_quay`,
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
- **On a bridge** no wall (`under_decks`, w19): traced round the abutment, it ends where the ground comes up to the deck. Before, one stood across
  the street on Pont Chauderon.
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

**Chemin de Montolivet (`montolivet.py`, w19).** The path passes under the railway in two short tunnels. Their mouths, wing walls and the banks beside
them are placed by hand from the laser; the ground in them comes from `pipeline/terrain/laser25.json`. `test/through.test.js` rides through both ways.

**Rue du Simplon (`simplon.py`, w19).** The railway's walls south of the station: a front wall up to a ledge, a second one up to the old platform 5, the yard's sides, the viaduct, the platform's edge.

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

**Past a wall's end (`ease_ends`, w19).** The ground is cut cell by cell, so past the end of a wall the step ran on to the edge
of its last 2 m cell. Where a way leads past there (a stair along the wall, a path round its end), riders met a ledge up to 2 m high
across it. Such a wall gets `x: [m, m]`: that much of its start and end is not cut, 3.5 m at most; the ground there keeps the slope
the way was given. The wall itself stands as before. A wall right across a way is left as it is.

**Two bridges side by side (`ABUTMENT_GAP`, w19).** Where the abutments of a street and of its pavement end less than 1.6 m apart, the
first runs on to the second: the ground fell away in the gap before the deck.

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
moves other walls a little). A wall's stone, stains and ivy hang on its name (`numberOf` in src/world/walls/format.js), so the others keep their look.

Low walls and fences that OSM maps along a retaining wall are the same wall: `pipeline/props/build.py` leaves them out
(`is_retaining`).

To look for holes at the mouths, and anywhere else: `node tools/hole-scan.mjs --url <server> --out <dir>` rides every way
with the sky painted magenta.

## Wave 19: one wall per step, as long as the step

- **Lines** that turned back on themselves are straightened (`untangled`, `straight`); of two walls on one step the one that says less goes
  (`one_per_step`); tops run evenly (`smooth_top`). Feet and tops are read from the ground as it is drawn in the end (`ground_as_drawn`).
- **`grown`**: from each end the survey's step is followed (`GROW_STEP` 1.2 m high) to the next wall, a house, a way across or a deck.
- **`yields`**: a path mapped up to `YIELD` too close gives way: the wall stays on its step, `pipeline/roads/street.py off_walls` moves the path.
- **`stepping`**: lines mapped as a plain `barrier=wall` hold up the ground too, where the survey steps along them.
- **`guarded`**: a wall that drops more than 1 m beside a way or a square gets a railing on its coping (`r: 1`, drawn with the fences by
  `pipeline/props/build.py`), round the old town's terraces a stone parapet (`drop`). The landmarks layer draws its
  parapets only where there is no wall (`pipeline/heroes/build.mjs`, run after this build by `pipeline/rebuild.sh ground`).

- **`railings.py`** (w19, report 70): railings on all other walls, measured. The laser of 2025 holds a railing as "not classified" points 0.6 to 1.3 m over the ground on
  top, in one line; mapped fences the game had dropped count too. `railings.json` keeps the lines, `mark` notes them on the finished walls (`r`: 1,
  or `[[from, to], ...]` in metres along the wall: it is never cut there, or the ground beside it would move) whose upper side people can reach (`walk_on_top`): a way or square within 4 m, or level open ground with a way on its level within 40 m. To measure again (after walls moved): `railings.py --laz <tiles>`, needs laspy. Then `rebuild.sh ground`, `city`.
- **`crests.py`** (w20): what stands on the edge of every wall, measured on the same laser: stone, and how high, or nothing solid (a railing). By rule every wall under a street had
  a stone parapet of 1 m and every one under a path a railing; 3.4 km of those parapets are railings in reality and 1.8 km of the railings are stone. `crests.json` keeps the
  stretches; `mark` notes them on the finished walls: `t` = `[[from, to, dy], ...]` (the top stands dy m higher there) and `r`. Drawing and colliders take the wall in pieces
  (`asMeasured` in src/world/walls/format.js); the ground is cut along the whole wall as before. Where a way leads over a wall (`led_over`) its edge stays low.
  Measure again after the wall lines changed: `<python with laspy> pipeline/walls/crests.py --laz <folder of the copc.laz tiles>` (half a minute).

## Walls placed by hand in the west (w19)

`west.py` holds lines measured on the classified laser points of 2025: the face of the wall, the ground at its foot and on top, low side on the right. `join()` adds them to the lists of
`build.py`; `RAIL` names those with a railing, `MOVED` the mapped ways they replace (the props layer leaves those out too). After a change: `rebuild.sh ground`, then `props`.

### Straight lines, and the walls along the Avenue du Théâtre

- `even.py`: the half-metre survey shows a straight wall as a staircase, so found walls jumped up to 0.4 m back and forth. Where a line bends left and
  right by more than 12 degrees within 4 m, `laid_even` lays the fewest straight pieces that stay close to the step (median 0.18 m, as before), off
  every way and house. Real corners and ends at other walls stay. Whole map: 2,280 m of zigzag of 43.5 km before, 365 m of 46.1 km after.
- `theatre.py`: walls placed by hand on the laser points along the Avenue du Théâtre, the Chemin des Magnolias, under the Avenue
  Benjamin-Constant and on the Promenade Jean Villard-Gilles, each with foot and top. They replace the mapped wall 329763596.

## Walls placed by hand in the north (w19)

`north.py` is the same for the ground north of the Place de la Riponne. Rue des Deux-Marchés (report 43) has its own frame there: u along the street, v across.
- `THROUGH`: tagged passages (`tunnel=building_passage`) whose street runs on level under higher ground. They become tunnels open from end to end, with the opening and levels given
  there. `pipeline/roads/build_roads.py` reads them as tunnels, `pipeline/buildings/build.py` opens the house over them (`corridor()`, `Floor`), and `off_passages()` leaves out walls read from
  the survey inside them.
- `FREE`: walls that carry a roof and hold up no ground (`nt`). `GALLERIES`: roofs on such walls that no source of the buildings has.
- `north_faces.json`: faces of walls as (x, z, foot, top). The traced lines (`cliff`, `street-…`) follow the 2 m grid and keep clear of the ways, so they stood 1 to 3.5 m off. Measured every
  2 m along the old line: the cut across it with the largest step between the laser's ground points of the 1.2 m on both sides, kept where at least 4 stations in a row agree to 0.5 m (`davel-terrasse` and `tunnel-*`: read off by hand).

After a change: `rebuild.sh ground`, then `city` (the gallery and the passages are in the houses).

## The stone arch of the Avenue d'Ouchy (w19)

Under the railway beside the station the street has no tunnel box: `src/world/underpass/` draws the arch whole, from its own measured table
(`plan.js`: walls, vault, floor, kerbs, paint) and has its colliders. `ouchy.py` tells the steps here about it: the ways in it, their heights
and lanes, the outline no other wall may stand in, and the two walls beside its south front. The outline stands in both files;
`test/underpass.test.js` compares them.

## Walls measured and placed in the south-east (w19)

`southeast.py` has the walls placed by hand there (terrace over the Avenue d'Ouchy and the tracks, Avenue des Alpes) and `southeast_faces.json` over 300 walls the rules had found up to 2 m off their step, or not at all: a line read from the 2 m grid
leaves a cone of ground before the wall and a pit behind it. Each was measured every metre on the ground points of 2025: the cut across the old
line with the largest step, the same from metre to metre; the edge of the terrace where it reaches out over its wall. Three rules came with them:

- Found walls give way to a measured one only where they are drawn within `FACE_TAKES` (2.2 m) of it, not 4.5 m: the walls on the next step stay.
- `once`: of two walls on one line with the same low side the shorter one goes.
- `stretches` (in `on_a_step`): of a wall found by rule or mapped, the stretch where the survey has the ground on one level goes; one along a way's edge that stands on an
  even bank goes whole. Not for walls placed or measured by hand.
- `east_hand.json`: four walls read off the laser points by hand, what no trace could follow (steep rock, a raised bed). The traced lines of `east_faces.json` and
  `southeast_faces.json` run through `even.straight`, as those of the north-west: the raster of the points is no bend.
- `pipeline/stairs/clear.py` also takes out the walls the rules set on the cheek of a flight built by hand.
- `on_a_step`: a `cliff` whose half-metre survey is an even bank goes, and so does a wall at a front (`g`) with another wall on the same step
  up to 4.5 m in front of it (the floor of a light shaft was filled up to the street between the two).
- A street's kerb that ran past the step beside it kept the wall off its place: `roads/street_survey.json` ends 84 of them at the wall.

## Rue du Maupas, Place Chauderon, Mon-Repos, and mapped walls that were missing (w19)

- `corners.py`: walls placed by hand on the laser points of 2025: the wall with its railing between the Rue du Maupas and the yard of the garages, the low wall round the lawn
  at the Place Chauderon, and one wall round the south of the Parc de Mon-Repos, from the main gate to the Avenue des Mousquines. `MOVED`: the mapped line they replace.
- `mapped_faces.json` (`mapped.py`): mapped retaining walls that the grid had not shown (line up to 1.5 m off, or another level in the same 2 m cell), measured on the laser points
  and only where no wall stood: 24 runs, 171 m. Taken off the list by hand: runs under 2.5 m, and four with no room between two ways or on a narrow path (OSM 1333223173, 1164427995, two of 588639400: 74 m), and two in the ramp of the m2 at Jordils, which has walls of its own. Unlike the walls placed by hand they still go to the edge of a way they would stand on (`off_the_ways`).

## Place de la Madeleine and Place du Château (w19, reports 127 and 130)

`madeleine-rand-n`, `-rand-s` (stone edge between gravel and bank), `-spielplatz` (up from the playgrounds to the terrace) and `-garten` are in `yards.json`; `madeleine-efeu`,
the wall under the creeper, stands free (`FREE` in `corners.py`; its line runs from east to west so that the green side, `IVY` in `src/world/walls/index.js`, looks at the square).
`chateau-cour` and `chateau-cour-s` (`DROPS` in `corners.py`) are the parapet of the esplanade north and south of the great stair, 0.8 m over the gravel; the level given is 0.2 m
lower because a drop's parapet is 1 m high. The four blocks beside the stair are `solids` in `pipeline/stairs/by_hand.json`. Measured on the laser of 2025.

## The feet of walls, and walls by hand at the Rue Pierre-Viret and the Flon (w19)

- **Foot.** A wall found by rule stands on the ground within 2.5 m of its face, but at most `HANG` (1.5 m; `HANGS` for a single one) over the lowest of it: with the lowest
  alone the ground stood over 3.7 % of the feet, with the median alone 700 m of wall ended in the air.
- **`viret.py`** (reports 8 and 9): the wall under the terrace is one line on the laser points of 2025, with the levels on both sides; the two mapped
  pieces with a gap between them are left out.
- **`flon-metro-*`** in `build.py` (report 19): the hill's edge behind the metro entrance, between the two houses and behind the shop;
  `flon-metro-coin` closes the gap up to the terrace. `flon-metro-haut` stands inside a house: only the ground is cut there (`BEHIND_FRONT`).
- **Ends made by a stair's opening** (`stairs/clear.py`) are eased once more, off the line of the way itself (`EASE_LEAST`).

## Walls placed by hand in the north-west (w19)

- `northwest.py` + `northwest_faces.json`: some 50 walls between Vigie, Beaulieu, Montétan and Vinet, traced on the laser points of 2025. A rough line (`SEEDS`) is enough: `northwest.py <folder of the
  laser tiles> [name …]` finds the face across it every metre, follows it past both ends until the step ends or a house stands in the way, and writes line, foot and top. `HAND`: read off by
  hand, where a wall turns every few metres. Names must be new (`join()` stops at one that is taken: the levels of the other wall would be laid on this one).
- `chauderon-pont` goes on from `vigie-pont` under the Pont Chauderon: the yard east of the bridge is level up to a wall of 9 m along its west side, open at the arch where the m1 goes into the portal of the station Vigie. The survey of 2021 had a slope there.
- **Tops given by hand are not capped.** `heights()` limits walls it found itself to `MAX_H`; the cap also cut walls with a top from the survey, point by point: battlements of 6 m on the front of
  the car park at Montbenon and behind the metro at the Flon, and cones in the ground behind them.
- **Bridges end at the wall they start from.** Mapped bridges reach 1 to 5 m past it; no ground was filled in under that end, so it fell away behind the wall.
  `land` in `pipeline/roads/deck_survey.py` gives the metres on the ground, and `beside_ends()` leaves the wall open where the bridge's own abutment stands in its line.

After a change: `rebuild.sh ground`, then `city` (railings, mapped walls left out).

## Walls placed by hand in the south-west (w19)

- `southwest.json` (`southwest.py`): faces as (x, z, foot, top), low side on the right, followed on the laser's ground points half a metre at a time. They stand where a found wall stopped
  short of a corner, a stair or a house (the ground ran down past its end as a cone or a pit), or had the levels of another terrace. `PARAPET`: a street above. The found and mapped
  walls beside them give way as for all walls placed by hand.
- `l` in a record: foot and top are both given; `pipeline/terrain/terraces.py` lays the ground beside the wall on them.

## Old town and north-east: traced on the laser (w19)

`trace.py` follows the face of a wall from a seed, both ways, on the classified ground points of 2025: metre by metre the cut with the largest step, a real one (most of it within
0.4 m; a bank is not). `east_seeds.json` holds the seeds (measured faults of `ground_check.py`, `check.py` and `steps.py`), `lines` drawn by eye on a picture of the laser ground where the
face breaks off at a hedge or a corner (they are set on the face within 1.2 m), and `drop`: traced lines that made the ground beside them worse (a bank, the top of a hedge). Only stretches
where the game's ground was more than 0.4 m off beside the face become a line in `east_faces.json` (foot and top per point, low side on the right); `east.py` joins them. They stand as
placed by hand: rules keep clear of them, a path mapped along one moves aside, one that leads through leaves a gap, `guarded()` gives them their railings.

    .venv/bin/python -W ignore pipeline/walls/trace.py <folder with pts.npy, cls.npy, off.npy> pipeline/walls/east_seeds.json pipeline/walls/east_faces.json

It reads the ground and the ways as they are now and keeps the lines that are in the file already. Run `rebuild.sh ground` after it, then compare the faults round every line before and
after: of the first 305 lines 110 did harm; those that did not help either are not in the file (132 are left).
That count alone took too much away: 56 stretches (540 m) of the lines it had dropped are a sheer step in the laser of 2025 and had no other wall within 1.2 m, so that
the ground lay there in 2 m teeth. They are back; before dropping a line look at a picture, and check that another wall stands there (`test/corners.test.js`).

South-east (x > -260, z > -520): the same with `south_seeds.json` and `south_faces.json`; `hand` in the seeds are lines set by eye on the laser picture where the tracer finds none (a raised
bed, an areaway). 717 lines were traced and built once: they took the faults near ways from 61,137 to 43,556 half-metre cells. 274 are kept (cut free of the ways, straightened within 0.45 m),
those that mend most per point and those at reported places. The others (about 4,300 m of them with no other wall within 1.2 m) are real steps mostly, left out because all walls
together have to stay under 170,000 triangles and 200 kB (`test/walls.test.js`); `trace.py` finds them again from the seeds.

### The west (w19)

`west_seeds.json` -> `west_faces.json`, the same way. 753 seeds are places within 7 m of a public way, x < -250, where the game's ground was more than 0.5 m off all the laser shows
within 0.75 m along a step of a metre or more; 7 are places somebody saw in the game. Of 590 lines traced 149 are in the file: 355 were
built and measured, and the budget of triangles (a test) has room for the 142 that helped most and the 7. `drop` has those that did harm, stood on a way or beside the rails.

A finished wall whose two points lie beside a way, but which crosses it between them, is parted there (`crossing` in `off_the_ways`, w19): the point test alone left a mapped wall across a footpath (OSM 1266301412). Walls drawn by hand keep their line, but a point of theirs that stands on a way moves out to its edge if that is at most 0.75 m away (`off_a_way`; a surveyed street ends at its kerb there).

### Low walls (w19)

`low_seeds.json` -> `low_faces.json`, the same way: garden walls, kerbs of beds and yard edges 0.45 to 1.5 m high. The rules look for a metre and more; what is lower
came out as a crumpled bank or a heap beside the street. A seed is a level step in the ground points of 2025 (both sides flat, the step within half a metre) along at least
9 m of which the game had no wall. Of 931 lines traced 328 are in the file (5.8 km): those one sees from a street, that stand alone (another wall within 3.4 m is mostly
the same one) and end at a house, a wall, a stair or where the step runs out. Hooks of less than 3 m at an end are cut off. With them the ground stands within 0.4 m of the
laser on both sides of the line at 75 % of all looks; before it was 21 % (`test/walls.test.js`).

### Below the station: Grancy, Stucky, Ficelle (w19)

`grancy.py`: the west wall of the m2 between the station Grancy and the bridge over the Avenue Edouard-Dapples, the edges of the Terrasse Alfred-Stucky
(with a railing), and the cut behind the shops of the Boulevard de Grancy 4, whose fronts are a model (`src/world/heroes/grancy.js`). It takes out what
stood there before (`REPLACED`). A wall hidden by a front (`g`) is not moved off a way: it would stand in the windows. `test/grancy.test.js`.

### Terraces and yards behind a pavement (w19)

`yards.json` (read by `yards.py`): 22 walls read off the laser points of 2025 by hand, at places somebody saw in the game. No map had them and no rule found them, and the 2 m grid drew their step as spikes and
mounds before the houses. Each has the ground at its foot and on top; `test/yards.test.js` holds the ground beside them to both.
Three more (w19, ledges), where a way climbed a sheer wall that the game did not have: `yard-treppe-238`, `yard-hof-455`, `yard-universite-142`.
The yard west of the children's hospital: `yard-chuv-rampe` (platform and ramp up, over the street), `yard-chuv-tor` (the ramp down between them, which ends under the yard) and `yard-chuv-nord`. They
replace the mapped wall 46824918 (`MOVED`); 121 corners in `terrain/path_levels.json` (`hand`) hold the levels between them.
Three keys more (w20): `crest` = the wall's top is one level line at the measured heights; `instead` = [ids of the map] the walls it takes the place of; `hidden` = only the ground steps along the line and
nothing is drawn: a hand-made house stands on it and brings its own face (`palmiers-rand`, the pit of the hotel at the Rue du Petit-Chêne, `src/world/hero-palud/palmiers.js`). `gaps.py` leaves hidden walls alone.
Put an extra point right beside a step in the top or the foot: `heights()` takes the highest top and the lowest foot of three neighbours, so a step reaches one point further than it is written.

The north end of the bridge of the Chemin du Château-Sec (w20): `chateau-sec-nw` and `-ne`, its parapets of concrete, which swing round to the street on both sides (`what`: "concrete", seen on the photo). The deck's railing begins
behind them (`OPEN_EDGES` in `pipeline/roads/build_roads.py`), its first 2.5 m lie on the ground (`SOLID` in `pipeline/terrain/joints.py`). Before that the railing stood straight on to the street with a hole of 2.4 m beside it.

The end of the metro's bridge over the Avenue Edouard-Dapples (w20): `dapples-metro-ouest` (its embankment with a parapet a metre over the track, 43 m) and `-est` (the platform the footbridge ends on). Between the two the wall
under the bridge leans back by 24 degrees: a block with a sloping face (`h` of `solids` in `pipeline/stairs/by_hand.json`), the 2 m grid stays at the level of the pavement behind it.

### Nothing that is laid out later moves a wall (w20)

A wall on a step the survey measured keeps off bridges, not off parked cars or bike stations. Those are laid out after the walls, from a list the walls had read before: 700 m of wall came and went with it, and three stretches had
been missing since a car of an old list was parked there. Only walls guessed off the 2 m grid still give way to them (`blocked()`). `test/walls.test.js`: "keeps its wall, whatever is parked before it".

### Two walls one behind the other (w20)

A terrace between two walls went wrong in two ways, both found by measuring the ground 0.6 to 1.5 m before every wall against the laser of 2025.
- **The top was read across the second wall.** `heights()` takes the highest ground up to 4.5 m behind the face; with another wall on the way that was the ground above both, and 140 m of wall stood as high as the two steps
  together. `terrace_behind()` finds that second wall and reads the half-metre survey between the two. 111 m of it can be compared with the laser: 109 m came nearer, one went away, the mean error fell from 3.1 to 0.9 m.
- **The ground before the upper wall was filled up.** `settleVertex` in `src/world/walls/cut.js` puts a corner that lies before one wall and behind another on the terrace, because the bake digs the ground behind every wall.
  Where the lower wall only ends there or passes by, that put a heap up to 7 m high against the upper one: 100 of 127 corners it raised should have stayed. Now most of the corners round it, on its side of the walls, must lie
  up there already (`onLevel`): 549 places before walls are better, 45 worse, the mean error of those that changed fell from 1.7 to 0.6 m. Thirteen strips too narrow for such neighbours have their level in `path_levels.json` (`hand`).

Tests: "before a wall it stays at its foot" and "one with a second wall behind it" in `test/walls.test.js`.

### Terrace of the cathedral (w19)

`cathedrale.py`: the bastion over the garden of the Vieux-Lausanne with its stone parapet (top level at 526.80 all along, laser 2025) and, a line of its own, the
wall of the court beside it. `IVY` in `src/world/walls/index.js` says that the first is bare and the second green, as photos show them.

### Beside and behind the Palais de Rumine (w19)

`corners.py`: at the Escalier de l'Université one wall (`rumine-terrasse`, bare stone, railing along its whole edge) goes from the head of the stairs round the yard
behind the kiosk to the square; `rumine-hof` holds the landing, and two curved stone parapets (`rumine-rampe-s`, `-n`, in `FREE`: they hold no ground) stand beside
the broad flight. Behind the palace `rumine-nord` and `rumine-nord-o` are one round parapet at 514.4. The ground beside them is read from the laser of 2025
(`hand` in `terrain/path_levels.json`), the steps are in `stairs/by_hand.json`. `test/rumine.test.js` holds all of it.

## South of the Flon (`flon_sud.py`, w19)

The Avenue Jean-Jacques-Mercier over its shops, one line of 146 m on the edge the laser has (it came from three sources, up to 0.8 m out over the roofs, with a hole of 12 m), and
the car park on the roof at the Rue du Grand-Chêne: parapets, the ledge over the station and the edges along its two ramps. Its bays are in `roads/street_survey.json` under the aisle 128920319.

**Ends eased by hand (`EASED` in `build.py`, w19).** The game cuts the ground along a wall to the edge of the wall's last 2 m cell. `ease_ends()` stops the
cut before a way, but leaves walls with given levels (`LEVELS`) alone: easing all 194 ends of those took six ledges away and made four new ones. So only
the ends where the robot cyclist stopped on a path that is even in the laser are listed, by their coordinates; the build says when one is no longer found.
`build.py --eased` sets them on the file as it is.

**Slope between Avenue Jules-Gonin and Avenue Jean-Jacques-Mercier** (report 95): `gonin-bas` holds the bank along the lower pavement (2.7 m high in the west, 1.3 m in the
east), `gonin-marches` stands behind the eight steps, `gonin-haut` and `gonin-rampe` beside the ramp of the car park. Foot and top per point, swissSURFACE3D 2025. `BANK` is the
planted bank over it: walls found there are left out (`NOT_WALLS`, 3.4 m to each side). The bank's levels: `terrain/path_levels.json`. Test: `test/gonin.test.js`.

## Gaps between two walls (`gaps.py`, `gap_faces.json`, w19)

At about one of 25 places a rider passes, a wall ended and the next one, or a house, stood a few metres further: between the two the 2 m grid let the ground fall in sharp green triangles. `measure()` follows the step
the laser of 2025 shows from every end of a wall near a way, cut by cut and round corners; two cuts with too few points are jumped; where that finds nothing, the straight way to the next wall or house counts if the step
is on 60 % of it. `close()` lengthens the walls by these pieces at the end of `build.py` (`--gaps`: only this, on the file as it is). No piece goes into a stair's opening, a house, a well, onto a deck or rails, or across a way.

Walls have a limit of triangles (`test/walls.test.js`), so `thin()` first leaves out points that lie on a straight line, and of about 3,000 measured pieces the file holds the 805 worth most per triangle and one placed by hand at the stair (223.5, -1104.8). How they were
chosen: all laid at once; kept if the ground beside the piece came 5 cm or more nearer to the laser (mean, 1.8 m to each side) without new bare steep ground, or if at least three samples of steep ground went; ranked by
(metres gained x length + 0.12 x samples of steep ground gone) / (points + 0.5), 1.6 times that within 8 m of a way; then as many as fit. `drop`: tried and wrong (a door's path, a surveyed front, a path that became a step).

The count: `node tools/steep-ground.mjs` (bare ground steeper than 50 degrees beside the ways, real banks among it): 3,024 places before, 2,670 after. To mend more, triangles must come from somewhere else.

**Slits of a few decimetres** (`welds.py`, w20, report 137): two walls that should meet missed each other by 5 to 80 cm at 143 places; the low sun drew bright stripes through some. At the very end of `build.py` (`--welds`: only this) an end that
misses another wall moves up to 35 cm to it, or gets a short piece more, where both stand over the same ground. Not across a way, a deck, a stair's opening or a house; six are left for such a reason. Test: "two that should meet do" in `test/walls.test.js`.

**Beside the ends of stairs** (`walls` in the same file): the ground right before the first or last step fell into a hole or stood up in a spike where the step beside the stair had no wall, and no wall ended near enough to
be carried on. The steps were traced on the laser from points round the end and laid where they brought the ground nearer to it; only the part outside the stair's own opening and off the ways is built (11 walls; a twelfth stood at the Escaliers des Grandes-Roches, which a model draws since w28).
31 corners of the grid round such ends are in `terrain/path_levels.json` (`hand`), each kept because it helped. The count: `node tools/stair-ends.mjs`: 99 ends before, 84 after, 25 of them right as they are
(`test/stair_ends.test.js` lists them with the reason).
