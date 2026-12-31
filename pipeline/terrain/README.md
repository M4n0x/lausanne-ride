# Terrain pipeline

The heightfield (`public/data/terrain/height.bin` + `meta.json`, ARCHITECTURE §4) is both the physics
ground and the rendered ground. Format: u16 LE, height = 300 + v × 0.01, 1250 × 1500 vertices at 2 m,
x0 −1249, z0 −1499.

## Regenerate

```sh
.venv/bin/python pipeline/terrain/fetch_swissalti3d.py     # once: swissALTI3D 2 m tiles -> data-raw/swissalti3d/
.venv/bin/python pipeline/terrain/fetch_swissalti3d.py --res 0.5     # once: the same survey at 0.5 m (street levels, tunnel mouths, walls)
.venv/bin/python pipeline/terrain/bake_heightfield.py      # mosaic -> public/data/terrain/height.bin + meta.json
rm -f data-raw/terrain/height.orig.bin                     # only after a re-bake (see below)
.venv/bin/python pipeline/terrain/condition_corridors.py   # rideable corridors, writes height.bin again
node --test test/terrain-corridor.test.js test/terrain.test.js test/water.test.js
```

`condition_corridors.py` always starts from `data-raw/terrain/height.orig.bin` (copied from
`height.bin` on its first run), so it can be re-run any number of times, e.g. after roads.json,
bridges.json or the building footprints change. After re-baking, delete `height.orig.bin` first,
otherwise the old bake is conditioned again. `meta.json` keeps the bake's `lakeLevel` / `lakeCells` and
gains a `corridors` entry. Report: `reports/terrain-fix/condition.json` (before/after centreline
steps, cells changed, worst ways). `CC_DEBUG=1` also dumps `/tmp/cc_debug.pkl` (profiles, masks).

## Why: corridor conditioning

swissALTI3D is a bare-earth DTM at 2 m. Where a street runs along a retaining wall or a building line,
the 2 m cells straddle the wall, so streets and stairs get 0.6–1.5 m steps and 30 %+ ramps that do not
exist (the robot cyclist found ~410 such spots, `reports/robot/`).

## Method

1. **Inputs**: every way of `public/data/roads/roads.json` except bridges, tunnels, indoor ways,
   decks (`ys`), elevators / platforms / corridors, and `area` polygons (handled in 2).
2. **Pedestrian areas** (`area` polygons): 5 × 5 median + light Gaussian, change clamped to ±1 m,
   blended out over 3.5 m; they also join the 2-D slope limit (5) at 15 %.
3. **Longitudinal profile** per way, sampled every 1 m: median of the DTM across the corridor
   (lake cells excluded) → 5 m running median → Gaussian σ 2 m → slope-limited envelope
   ((upper + lower Lipschitz envelope) / 2) with grade g = 22 % (raised to the way's sustained 20 m
   grade, max 28 %); steps g = 55 % (continuous ramp, ≤ 0.3 m per 0.5 m). Profile stays within 2 m
   of the robust DTM profile. Cross-fall: least-squares across the corridor, clamped to ±6 %.
4. **Junctions**: shared OSM nodes get one height (width-weighted mean of the profiles); each profile
   is corrected piecewise-linearly to it. Ways meeting a deck end are kept flush with the deck height
   for 4 m. Centreline samples on frozen cells (building interiors, decks resting on the ground) are
   anchored to the original DTM.
5. **Cross-section**: flat within max(half-width + 0.5 m, 2.2 m), smoothstep back to the DTM over
   3.5 m. Every corner of the grid cells under the riding surface (centreline ± min(hw, 2 m)) follows
   the way (otherwise the triangle interpolation re-creates the step). Overlapping ways: the way
   whose edge is nearest sets the level, ways within 0.6 m of it are width-averaged, others (other
   levels: cliffs, stairs passing under) are ignored there. Then a 2-D slope limit (same envelope
   idea on the 8-connected corridor vertices, edges > 2.5 m cut as real walls, change ≤ 1 m) removes
   the leftover seams between neighbouring ways.
   **Streets with measured kerbs (w18)** are level from the outer edge of one pavement to that of the other, each side with its own
   width (`band_corners`), and the profile is read between the kerbs instead of round the line: with the old half-widths, 14 % of the
   wider pavements bent down a bank or up a slope. The pass that pulls the ground towards the survey spreads its corrections only
   outwards, from the street to what lies beside it, never from a bank back onto the pavement.
   Measured streets lead, everything else follows them (w18): a sidewalk or crossing whose line lies on one takes its level
   (`follow_streets`), the height of a shared node is the street's, and in the slope limit a path beside a street comes to its level
   instead of both meeting half-way (`lead`). Before, paths up a terrace took the edge of the street along, by up to a metre.
   A path comes to a street's level only along its own line (`pairs`, see `ridden`), not where it runs beside or above it, and no vertex moves
   further than the limit above.
   A wall in the half-metre survey (`step_edges`: 1.4 m or more within a metre, 2 m in all) is a wall for the slope limit and for
   the smoothing too, whether or not one is drawn there yet, except where a rider goes over it (a path onto its stair). Smoothed away, a
   terrace edge was never found by the wall search again.
   **Last of all (`ease.py`, w18)** the vertices under the small steps that are left (0.3 to 0.65 m within a metre) move by the least that
   evens them out, at most 0.2 m, never at a wall, a deck, a dock or the shore, and never so that a step next to it grows.
6. **Never touched**:
   - cells at or below lake level + 0.5 m (the water mask was baked from the heightfield); no other
     cell is lowered to that level, so the shoreline does not move;
   - terrain under bridge decks (decks.json footprint + 0.25 m), except the riding cells of a way
     passing ≥ 2 m below the deck;
   - building interiors (`footprints.bin.gz`, passages are already cut out). Only the first ring of
     vertices inside a footprint may move, and only where it carries a way's riding cells.
   - Next to walls the street is raised rather than lowered: outside a footprint the ground may drop
     at most 0.3 m, or down to the buried wall foot (pipeline/buildings buries wall feet to
     terrain-min − 1.5 m; collider yMin = terrain-min − 2 m) but never more than 1.5 m; a street
     profile is raised up to 1 m to respect that.
   - Points other layers baked from the heightfield keep the original ground (within 3 m, blended out
     to 7 m): dock positions, dock spawns and their 10/20 m start line, landmark anchors.

## Results (2026-12-22)

See `reports/terrain-fix/condition.json` and `reports/terrain-fix/robot-{before,after}/`.
Centreline samples (1 m; 0.5 m on steps) with a step > 0.3 m: 5999 → ~660; > 0.6 m: 1762 → ~210.
Ways whose max step ≤ 0.3 m: 82 % → 96 %.

Known leftovers: ways where the DTM has a real cliff or a structure under the way (e.g. footway
1394931027 near Chauderon), ways tagged on top of
other levels without `bridge`, and ~40 ways (0.7 %) where two levels meet inside one 2 m cell and the
step moved rather than vanished.

## Round 2 notes

- The live `meta.json` is merged, not overwritten: any extra field (such as `encoded`) is kept, and `encode_height.mjs` runs after the write if it exists.
- **Open stairs (w15)**: `level_wells.py` (called at the end of `condition_corridors.py`, or alone on the shipped grid;
  `--dry`, `--cells`) fills the hollow the 2 m survey makes of an underpass stair to the level around it: the metro
  layer cuts the real pit. Only cells within `level` m of a cut (`pipeline/metro/wells.py`), only upwards, idempotent.
- **Forecourts (w19)**: `forecourts.py` (last step of `condition_corridors.py`, or alone on the shipped grid): the grid under the flight, landings and
  terrace of the Palais de Rumine, which the model draws and carries (`src/world/hero-palud/perron.js`, same numbers). `CAPS`: planes the grid
  stays under, for the terraces and stairs of the Synagogue and the Palais de justice de Montbenon. `test/forecourts.test.js`.
  w24: also the decks and basins of the Piscine de Montchoisi and the open-air pools of `src/world/water/pools-plan.js`. With `cells`, all corners of every
  grid cell the outline touches go down, or the 2 m grid climbs through the water along the edge. `test/montchoisi.test.js`.
- `repair()` (a guarded per-vertex fix for leftover steps) exists but is off (`REPAIR_PASSES = 0`). On the same data snapshot it gave 61 robot terrain spots against 59 without it.
- Spots that aren't the terrain's fault:
  - Footway 363725083: it's on layer 1, on the Terrasse Jean-Monnet slab.
  - Footway 1068999148: it's a bridge sidewalk.

- **Shafts (w19)**: `shafts.py` finds light wells and stairs the game does not build in the half-metre survey (up to 50 m², level paving all round) and closes them:
  the 2 m grid made a funnel of each (Place de la Riponne, 2 m deep). `shafts.json` has the 73 of them; run it again when stairs, metro or houses change.
  Its `hand` list has those the rule cannot tell (w20: the light shaft under gratings between the Rue de la Grotte and the garden wall; the laser looks through the bars, the street had a parapet and a trench two metres wide).
- **Squares on two levels (w19)**: `fit_areas` lays one smooth surface through a paved area. Where three cells or more of the survey lie over half a metre off it, the
  square is not one surface, and those cells keep the survey (a yard on two levels had a 2 m heap between them).
  Steps that the survey of the stairs has on level ground from end to end are mapped a metre beside their place and move no ground (`level_steps`): they made that heap.

## Wave 4c: surface polish (`surface_polish.py`, called from `condition_corridors.py`)

This pass fixes the ground between the conditioned ways: "paved dunes", zigzag banks and pyramid spikes (visual QA, issue 2).

- **Areas.** Each pedestrian area or plaza polygon in `roads.json` gets a robust trimmed plane fit. If the plane leaves more than 0.5 m RMS, a quadratic fit is used instead. A smoothed residual (σ = 3 m) is added back, bounded to ±0.35 m (`AREA_RES`). Cells more than 3 m from the fit (`AREA_DEV`) count as another level and keep the DTM. The result is blended outwards over 3.5 m, and ways crossing the area take their profiles from it.
- **Ramps (`RAMPS`).** The Escaliers du Marché chain (steps 23395578 … 1493604434, up to Place de la Cathédrale) gets a smooth, monotone profile:
  - isotonic regression of the cross-section median, then a Gaussian with σ = 2.5 m, then isotonic again;
  - flat cross-section within 2.5 m of the chain, blended out over 3 m;
  - the profile passes through the `escaliers-du-marche` landmark y (496.95), so the lowest flight is steep (max grade 0.75).
  - The covered wooden flight 302056845 gets its own ramp, anchored to the main one where they meet.
- **Terraces (`TERRACES`).** The Terrasse de la Cathédrale is raised to a level platform at 525.75 m, up to OSM retaining wall 1493604424. That covers 40 cells, by up to 5 m, and replaces the 42 % bank at (49, −892).
- **Smoothing.** Free cells are averaged with their neighbours (Jacobi, 12 iterations). Free cells are those within 4 cells of any conditioned cell, excluding:
  - way cores and their shoulder ring;
  - ramps and terraces;
  - lake, decks and building interiors.

  Neighbours more than 4 m apart count as a real wall and aren't averaged. No cell moves more than 3 m. The first ring of vertices inside a footprint is included and follows the ground outside, down to the buried wall foot. The DTM under the building is never used as a source, so there's no mound in front of walls.
- **Despike.** Cells standing out from all 8 neighbours by more than 0.35 m, and 1–2-cell ridges or troughs, are set to their neighbours' level. Riding cells are excluded.
- **Pins.**
  - Docks keep the original ground under the rack.
  - Spawn start lines are pinned only if the conditioned ground would start the rider uphill (one dock).
  - Landmarks no longer get a disc pin: the 3 vertices of the triangle under them are nudged so that y matches.

Results:

| Measure | r2 | r3 |
|---|---|---|
| Cells within reach with \|H − mean8\| > 0.3 m | 109.7 k | 52 k |
| Same, > 0.6 m | 46.7 k | 20.6 k |
| Single-cell spikes | 555 | 260 |
| Robot actionable spots (same data snapshot) | 164 | 143 |
| Robot terrain spots | 59 | 60 |
| Unclimbable | 0 | 0 |

Ways stay at 100 %. Before/after shots are in `reports/terrain-fix/polish/{before,after,compare}`.

## Wave 4d: quay promenades (`surface_polish.quay_promenade`)

This step reads the walls in `public/data/water/quays.bin.gz` (land on the right).

- **Promenade.** Vertices on the land side of the drawn wall (more than 0.3 m inland) get the local quay level up to the wall: within 15 m of the wall, blended back to the ground by 20 m. The level is a normalised Gaussian (σ = 6 m) of the ground 8–20 m inland, and never below lake + 0.6 m. That covers about 15 k cells and raises 1.9 k low shore cells.
- **Left alone.**
  - Building footprints, decks, the Escaliers ramp and the terrace.
  - Way cores, unless the change is 0.4 m or less.
- **Lake vertices in front of the wall face.** Each is lowered just enough for the shore triangle to reach lake level at the face (capped at 2.5 m), so there's no sloped apron in front of the wall. These are skipped:
  - lake vertices next to low land that stays low;
  - lake vertices on a riding surface;
  - lake vertices within 2 cells of a tree.
- **Order.** Re-run `pipeline/water/build_quays.py` afterwards: the coping height is sampled from this heightfield.

## Wave 8: under the bridges (stage 7b, `surface_polish.carve_under_decks`)

swissALTI3D interpolates across some bridges, so the bare earth fills the arches. The worst case is the Grand-Pont: its
western ~68 m was a flat fill at deck level, about 492.4 m. Inside the deck footprints (`bridges.json` decks), ground
within `CARVE_CLEAR` (2.5 m) of the deck counts as stuffed. So does ground within 3 cells of stuffed ground: that is the
DTM slope from the fill down to the open ground.

Stuffed ground is replaced by a harmonic (Laplace) fill. The fixed values come from three places:

- open ground under the deck;
- the riding cells of ways passing below the deck, which keep their profile;
- the ring of cells beside the deck that lie well below it: the valley floor, streets and squares.

Ground near deck level is never a fixed value. It bounds the fill from below with a slope instead: 3:1 (a retaining
face), or 1:1 within 2 cells of a way passing below. The ground is only ever lowered.

Some ground stays as it is, so riders who leave a deck land at its level:

- buildings and the lake;
- riding cells of ground ways at deck level, plus `CARVE_DRIFT` (2) cells around them;
- ground within `CARVE_GUARD` (4 m) of deck ends and railing gaps, but only outside the deck collider core.

Piers of the named bridges reach the ground at runtime, so they extend on their own.

A landmark on carved ground is neither pinned to the old DTM nor nudged, because a nudge raises a mound under the arch.
Its y is re-baked afterwards: `.venv/bin/python pipeline/landmarks/build.py`.

At railing gaps and deck ends, guard ground that is already more than `CARVE_CLEAR` below the deck is carved too: it
cannot catch a rider anyway. The 1:1 embankment next to ways passing below is limited to 1 cell. This opened the
Grand-Pont arch at about (−223, −736). `CC_NO_CARVE=1` skips the stage for A/B runs.

Ground the laser of 2025 saw under a low deck, from the side, at the level of the survey is no fill (`under_decks.json`, made by `under_decks.py <points.npy> <classes.npy>`, w19): those
vertices stay, and so does a piece of ground of which they are a quarter. Without it a footbridge along a slope got a trench 3 m deep, in every other rebuild.
After the shape of a low deck changed (`DECK_EDGES`, `ONE_DECK` in `build_roads.py`) run it again: under the south end of the Chemin du Château-Sec the bank was dug out 8 m deep until the list knew the wider deck (w20).

Result: 285 cells lowered, by 4.9 m on average, across 12 structures. Grand-Pont: 107 cells, mean drop 8.4 m. The table
is in `reports/terrain-fix/condition.json` under `underDecks`. Shots are in `reports/terrain-fix/bridges/compare`.

Guard ground is dropped where at least 70% of a gap or deck-end probe lies on another deck. A deck-to-deck seam, such as
the Grand-Pont and footbridge 934480365, needs no landing. Result now: 319 cells across 12 structures; Grand-Pont: 114
cells, mean drop 9.4 m.

Surveyed decks (`exact` in `bridges.json`, Wave 16): the guard at their ends is 2 m, closed ends have none, and where the
survey has the roof of a building beside such a deck (Parking Saint-François) it is taken out of the ground; stage 9 does not
raise it again.

### Building feet (Wave 9, stage 9)

Inside a footprint, the DTM can rise out of the triangles that cross a wall: mounds against façades, pyramids in
windows. Up to `WALL_RING` (2) cells inside a wall, a vertex is moved to the ground just outside the nearest wall,
plus `WALL_RISE` (0.3 m) per cell. It moves only if it stands more than `WALL_MOUND` (0.5 m) above that target or more
than `WALL_TRENCH` (1.0 m) below it. It never goes below the buried wall foot or the lake pad. Riding cells, lake cells
and cells within 3 of a parked car in `traffic/parked.json` are left alone. About 21.5k cells move.

### Open metro bed (Wave 9, stage 10)

The M2 track level is the DTM minimum across a 2.4 m band, so a bank could stand between the rails (north of Délices).
Under open, at-grade M2 track (flag 1 set, flags 2 and 4 clear), the ground is lowered to the track level − 0.1 m within
2 m of the centreline, with a 1:1 slope beyond. A drop is limited to 2.5 m; a higher bank is a cover or a portal. The
stage leaves buildings, the lake and riding cells alone. About 340 cells move.
Building feet skip drops over `WALL_CLIFF` (3 m). Such a drop is a building on a cliff edge, and lowering its inner ring
would notch the cliff top. `CC_NO_FEET=1` turns the stage off for A/B runs.

### Terrace edges (Wave 9, stage 11)

The heroes' parapets (`heroes.json` → `parapets`, on the Esplanade du Château and the cathedral terrace) stand on a bank
that the DTM smooths over about 3 m. Within 3.5 m of a parapet line:

- on the high side (signed offset below 0.35 m, the wall's centre), the ground rises to the plateau y;
- on the low side, bank cells drop to the level of the bank 4 m out;
- low-side ground still at plateau level (another terrace) stays as it is.

About 75 cells move. On the 2 m grid, the step takes one cell.

## Wave 9: retaining walls (stage 12)

`condition_corridors.py` stage 12 reads `public/data/walls/walls.json.gz` (pipeline/walls/README.md): within
3 m of each wall line, vertices more than 0.6 m behind the face rise to the wall's high level, the others drop
to its low level (never to lake level, never on riding cells, buildings, decks). Exception box
`RW_RIDE_OK` (flon-10, Grand-Pont sidewalk 1068999150): the upper way's riding cells may rise to its own level.
Re-run `pipeline/walls/build.py --heights`, quays and landmarks afterwards.

### Wave 10: metro bed after walls, stairwells, façade aprons

- **10 / 10b, metro bed.** `MB_SINK` is now 0. The bed sits at track level, so the metro re-bake, which takes the band
  minimum, no longer lowers the track on every round. After stage 12 (retaining walls), the bed's core is imposed again
  (centreline + 3 m). This includes riding corners within `MB_BALLAST` (1.6 m) of the centreline, such as the footway
  beside the M2 north of Délices.
- **13, stairwells** (`STAIRWELLS`, currently the Voie du Chariot pit at (−388.5, −771.5), r 4 m). The shaft gets a
  flat floor at the landing level (the pit's 10th percentile). A 2.5 m rim follows the nearest plaza cell outside, so
  the side takes one cell. The spiral stair west of it keeps its corridor profile.
- **14, façade aprons.** This covers free ground within 2 cells of a footprint and 5 cells of a way's riding cells. It
  drops to the nearest riding level + 0.15 m + 12% per metre where it stands 0.8–3.5 m above that. It only lowers
  (about 7.5k cells, mean 1.7 m), and it fixed the mound at the end of the Place de la Louve alley.

## Wave 12 stages (after 16, roof parks)

- **17, riding spikes:** a riding vertex (not a building, lake or deck vertex) that stands more than `RS_MAX`
  (0.5 m) above all of its riding 8-neighbours takes their median. It needs at least 3 such neighbours. The case it
  targets: wall ends that left a single core vertex at the DTM level. `CC_NO_RS=1` skips it.
- **18, pit fills:** `PIT_FILLS` boxes (x0, x1, z0, z1, below). Inside a box, vertices below `below` get a Laplace
  fill from the rim. The one listed box is the Place de l'Europe slot, a structure removed from the DTM.
- **16, roof parks:** only vertices whose 8 neighbours are all on the roof grid get lifted.
- **15b, outer ring:** a vertex stays at most `FS_NB` (0.3 m) above its lowest riding neighbour.

## Wave 15: errors in the survey, roof parks, lone points

- **`survey_fixes.py`**: places where swissALTI3D itself is wrong today (a building site, a pit left where a cellar or a
  shaft was open on the day of the flight, a square that has been rebuilt since). Each fix is a polygon with the levels
  read from the photo, the neighbouring streets or OSM, applied to the original ground before anything else; walls read
  the same corrected ground (`hgt_orig`). Add a place there rather than in a later stage.
- **Roof park Mon-Repos** (`ROOF_PARK_EDGES`, `roof_park_lawn()`): the lawn is a plane that dips under the car park's flat
  roof along a straight line behind the façade. The whole outline counts as building in stages 14 and 15 (`bld_s`), so the
  old slope under it no longer comes out through the façade.
- **17b lone points**: one vertex or a pair more than 0.9 m above (below) the third-highest (third-lowest) of its
  neighbours takes that neighbour's level: shafts, kiosks and hedges left in the survey were pyramids and holes 4 m wide.
  Not on ways, in buildings, in the lake or on its shoreline (the tip of a jetty is no spike), under decks or within
  3 m of a wall.
- Steps in the ground are walls now, not ground: see `pipeline/walls/README.md`, "Cliffs".

### Streets beside walls, tunnel mouths (w15, second part)

Everything here serves one rule: a street keeps the level the survey gives it, and a wall keeps its step.

- **Known walls (`fixed_walls.py`).** Walls whose line does not depend on this ground (OSM retaining walls, `SPOTS` and
  `SPOT_DROPS` in `pipeline/walls/build.py`). A way reads, writes and is smoothed on its own side of them only: its
  cross-section points closer than `CLEAR` (2.9 m) to a face move off it, the slope limit has no edge across it. Without
  this the terrace of the Place de la Riponne was a bank 15 m wide. Detected walls ("cliffs") are left out on purpose: they
  follow this ground, and the two would chase each other from bake to bake.
- **Read at half a metre (`Fine`, `mouths.py`).** The levels of the ways and of the tunnel mouths come from the 0.5 m
  survey, wherever the 2 m field still is what the survey says (`survey_fixes`, the roof parks and the ground under bridges
  change it on purpose). On the 2 m grid a wall is smeared over 2-3 m, into the street that runs along it.
- **Between two walls (`own_side`).** Points that come to lie behind the wall on the way's other side read the way's own line:
  the 2 m wide path between the edge of the Riponne terrace and the stair through it had sunk 1.2 m towards the stair's floor.
- **Which side (`surface.py`, `wall_side`).** For a path mapped right on a wall, the 0.5 m surface survey says on which side
  it runs. Trees and roofs are in that survey too, so a value counts only if it fits one of the two levels.
- **Tunnel mouths (`mouths.py`).** The survey climbs the headwall over the last 3 m. The street's level there is a straight line
  through the survey 3.5 to 9 m out; the portal in `pipeline/walls/build.py` uses the same line. Behind the headwall the
  street sets the first cells, except where a way runs more than `OVER_MOUTH` (3 m) above it: that way is on top of the mouth.
  Nothing is dug behind a mouth any more: the ground keeps its level over a tunnel, and the shader leaves it out inside. Where
  the road out climbs steeply (`RAMPS`: the slip road at Chauderon) the line keeps its slope.
- **Back to the survey (`to_survey`).** The slope limit works in two dimensions, so it also shares the difference between a
  street and the paths beside it: the street in front of the Place de la Riponne stood 0.7 m too high. Where the bare-earth
  and the surface survey agree (nothing stands there, so the level is sure), the ways go back to within `SURVEY_TOL` (8 cm)
  of them; the cells beside them ease out (`SURVEY_EASE`). Two limits: along the line a rider takes (`ridden`) no step gets
  higher than it was, or than the way's grade allows; and what is off by more than `SURVEY_MOST` (1.5 m) stays, it lies
  across a wall from the way that rides over it. `CC_SNAP=<dir>` writes the grid after every stage, to see which one moved a
  place. Streets more than 25 cm off the survey: 0.39 km of 142 km (3.1 km before), paths: 1.4 km of 161 km (3.2 km before).
- **Slope limit.** Neighbouring vertices more than `EDGE_BREAK` (2.5 m) apart are a wall and are not smoothed. Between a street
  and another way the limit is `WAY_BREAK` (1.0 m): at 2.5 m a street beside a ramp or a terrace was pulled up to 1 m off its
  own level and carried that along. Two paths still share the difference, the 2 m grid cannot hold both.
- **Paths beside stairs.** `LINE_PULL` (1.0 m): a path counts as that much nearer at the corners of the triangles its centre
  line runs over. The stairs beside it took them before, and the path had a step in it.
- **Judging a change.** One pass proves little: walls read the ground of the previous bake. Build ground and walls twice, then
  measure (`test/terrain-corridor.test.js`, `test/ground.test.js`, `test/walls.test.js`) with the walls of the same build.

## Wave 17: the ends of the bridges, levels no old survey has

- **Stairs between walls (`strip()` in `survey_fixes.py`, w19).** A stair 2 m wide beside a wall took the height of the ground next to
  it, up to 5 m off. `strip(name, half, points)` gives the ground along its line the heights of the 2025 laser points.
- **More kinds of fixes (`survey_fixes.py`).** `survey25`: the vertices inside the polygon take the 2025 surface survey where it
  shows open ground (even over 2 m), the membrane fills in the rest (trees, cars, the line of a wall). `ramp`: a strip along a
  line with a height at each of its points (a stair no survey saw). `water`: a channel open to the lake; `build_mask.py` counts
  the polygon as water (`channels` in `water/meta.json`), `build_quays.py` draws no quay there, its walls are in
  `pipeline/walls` (`vuachere`).
- **The street before a bridge (`joints.py`).** The bare-earth survey has the bridges taken out, and with them the first metres
  of the street: at 48 of 100 ends the road dipped 0.2-5 m right before the deck. The 2025 surface survey runs on from the
  street over the deck. `lay()` (last step of `survey_fixes.apply`) takes the ground 2.5-30 m before each end from it, as far
  as the two surveys disagree. `settle()` (stage 21, the last one) does the same once more over the last 6 m, because the steps
  in between read a street's profile across the end of the deck, from the ground under it. Where the survey has no street
  there it only fills hollows, and it moves nothing beyond a wall. Under each end stands an abutment (`abutments()` in
  `pipeline/walls/build.py`), and the ground is cut along it.
- **Decks whose end lies on the ground (`SOLID` in `joints.py`, w20).** The map ends some decks metres behind the joint, where their railing or girder ends. `SOLID` says how many metres at each end that are; the ground
  runs on under that part (`SUNK` under the paving) and the abutment stands at the joint. Avenue Juste-Olivier (7.45 m in the south) and Chemin du Trabandan: there one saw into a hollow under the pavement; the footbridge beside the metro at the
  Avenue Edouard-Dapples (2.45 m, a platform of masonry); the Chemin du Château-Sec (2.5 m in the north, 2.15 m in the south).
- **Under surveyed decks (stage 7b).** What pokes through the slab is taken away between the deck's ends only. The strip reached
  past them, and dug a trench into the pavement of the Grand-Pont where the Passerelle Lucy-Dutoit starts.
- **Headwalls** break the slope limit like walls do, and across one a way writes only downwards: the street over a tunnel's
  mouth does not lift the one inside, nor the other way round.
- **Walls an abutment stands for (`u`)** are left out where a way looks for its own side (`fixed_walls.py`): the street runs on
  over them. `AGAINST` (1.0 m): how close to a face a point may still read the survey before it counts as climbing the wall.
- **A ground change at the shore** needs the water mask, the quays and the wind fetch rebuilt (`pipeline/water/build_mask.py`,
  `build_quays.py`, `build_fetch.py`).

- **Ramps stop at walls (stage 7).** The flat cross-section laid under the Escaliers du Marché (`RAMPS`, 5.5 m to each side) does not
  reach across a known wall any more: the garden terrace beside the covered stairs sank 2 m towards them.
- **Levels under a roof (`RAMPS`, 4th entry).** Under the covered stairs the bare-earth survey only joins what lies on their two sides:
  the lower flight of the Escaliers du Marché lay 2.8 m too low, the landing at the passage 1.5 m too high. The raw laser points of
  2025 (swissSURFACE3D, `copc.laz`) reach in under the edges of the roofs. The levels read off them are in the table.
- **Paving wins over the ground (`src/world/terrain/ground-shader.js`, `BACK`).** The paving may lie up to 3 cm under the ground
  between two of its points; close to the camera that showed as dark or green triangles in the paths. The ground now lies 7 cm further
  away in the depth buffer only: nothing moves, but the paving is drawn over it.

How a joint is judged: ride the 3 m before every end of every deck and compare with the 2025 survey.

## Wave 19: the free ground on the half-metre survey

- **What the smoothing took (stage 7).** It averaged the ground itself: every bank, terrace edge and street side within 8 m of a way was
  0.33 m off on average, with kinks where it stopped. Smoothed is now what the stages before changed (`CHANGE_ITERS`, `CHANGE_BRK`). Ground
  that both surveys show at the same level (`OPEN_TOL`) is not despiked, lowered as an apron or sealed.
- **Fit to the survey (stage 20b, `refit.py`).** Each free vertex gets the height with which the drawn triangles fit the 0.5 m survey best
  (16 points per cell; no cell a wall runs through). Where a way lies over or under the survey, the difference fades out beside it. A
  corner of a way's cell that hardly carries the way may leave its level (`rests()`, `TILT`). What earlier stages set on purpose stays
  (`Made`: arches, quays, metro, terraces, pits, pins).
- **Fronts.** In a cell a house front runs through only the points before it count, and the vertices inside follow. The 2021 survey joined the
  levels on both sides of a house, or ran up to its roof terrace; where the 2025 one does not confirm it, the nearest ground it does see counts.
- **Last steps (stage 22, `ease.py`)** looks at the ground as the game cuts it along the walls, so also beside those.
- **Measures:** `ground_check.py` (streets off the survey, bends, slopes and kinks seen from streets), `house_check.py` (ground over or under
  the street's level at house fronts), `../walls/check.py` (walls that turn back or stand twice, peaks, spikes), `../walls/steps.py` (steps
  beside streets without a wall). All take `--grid` / `--walls` to compare two states.

## Places where the ground of 2021 is out of date or missing (w19)

`laser25.json` holds small areas of ground from the laser survey of 2025 (half-metre cells, 3 cm steps), made by `laser25.py <ground points.npy> <areas.json>`. `surface.bare()`, `survey_fixes.apply()`
and the raw grid of `condition_corridors.py` take them over the survey of 2021, so walls, streets and the baked grid all read the same ground. The laser calls canopies, flat roofs and decks
"ground" too: leave them out with `not`, or give the floor below them a height of its own with `level`. In the north (w19): `deux-marches-*` round the Rue des Deux-Marchés, `nord-*` for eight gardens and
yards the survey of 2021 has 0.6 to 4.5 m off (building pits, terraces laid out since) and one yard whose lane climbed into the house at its end.

"ground" too: leave them out with `not`, or give the floor below them a height of its own with `level`.
`viret-pied` is the path under the wall of the Rue Pierre-Viret, `flon-metro` the yard behind the metro entrance at the Flon.
Under the houses (`under_roofs.py`, last but the stairs) the ground stays below the roof the laser found: it came out through low wings as spikes. Many outlines
reach 2 to 4 m past the wall of the house: where both surveys see the ground itself in there (and `seen_roofs.py` no roof) nothing goes down
(`roof()`; until w20 the paving before such a wall lay 0.8 to 3 m too low, 239 places of which the laser shows 231 better now).
A large paved place is measured with `even` (m): small things on it go, gaps are filled from all round, no unevenness shorter than that stays, and the heights are kept in steps of 1 cm (`unit`): the low sun of the
game shows every step of 3 cm on level asphalt. `between` = [lowest, highest]: a pit or a street over the wall is no ground of it. So `museum-square` and `signal-slab` (w30: the square west of the station, a building
site in the survey of 2021). The areas of `tops.json` come after these, where two overlap the later one wins: `plateforme` there was cut back to the western museum.
Look at the photo of an area first: where a street was dug up on the day of the flight (Rue de Genève, Avenue d'Echallens, the pit beside the station) the survey of 2021 stays.

## Paths on the level of the laser (`path_levels.py`, w19)

Beside walls and stairs a corner of the 2 m grid could stand on the wrong level (the bank above, the yard below), and the path beside it got a ledge of up to 4 m.
`path_levels.json` holds these corners with the height the laser of 2025 has there; `condition_corridors.py` lays them just before the forecourts (which come last: the laser sees a model's steps, not the ground they hide). To measure again, on finished ground:
`path_levels.py <folder with pts.npy, cls.npy, off.npy>` (about a minute). Without `--add` it starts from nothing, so the ground must then have been built with an empty list. A corner stays only if every way,
ridden with the game's own height function (`tools/way-audit.mjs`), is at least as even as before. `test/through.test.js` checks the result.
About 250 of the `hand` entries hold corners that flipped between two levels from one rebuild to the next (any small change to a wall was enough), although the laser is clear about them: at least three ground points within 0.5 m, all on one level.
416 more (w19) are corners beside the ends of walls (`walls/gaps.py`) that lay 0.68 m off the laser on average, on the wrong level of the step; none within 0.8 m of a way, rails, a stair or the lake.
The corners beside the parapet of the Quai de Belgique are laid with them, but are not in the file: `pipeline/shore/shore.py` `quay_ground()` works them out.

### Single corners beside walls (`beside_walls.py`, `beside_walls.json`, w20)

What path_levels does for the ways, this does for the ground beside every wall: a corner that some step of the bake left on the wrong level is a dent in the lawn behind the wall or a heap before it.
`beside_walls.py <folder with pts.npy, cls.npy>` (half a minute, on finished ground) compares every corner within 3.3 m of a wall, as the game has it, with the ground points of 2025 on its own side of all walls, and takes those that are
more than 0.6 m off. Of 3,600 such corners it keeps about 180. Each of these rules is there because the pictures were worse without it:
- the corners round it lie on the laser. A whole patch that is off is a decision (a shaft closed, a building pit left out), one corner among right ones is a slip;
- it lies nearer to them afterwards. A bed or a step smaller than the grid is right in the laser and a spike in the game;
- it is clear which side of the wall it stands on (0.35 m from its face at least, on the level of that side);
- not where the ground is laid by hand, at stairs, wells, tunnel mouths, decks or the edge of the map;
- no way is ridden worse than before (`path_levels.proven`).
`kept` in `meta.json` names the corners to the game: `settleVertex` in `src/world/walls/cut.js` leaves them where they are. Test: "single corners beside walls" in `test/walls.test.js`.

## Gardens, yards and pitches on garages (w19, `tops.py`)

The survey of 2021 has the street's level under a garage, and the house model has its lid as a roof: a lawn with trees was a block with a flat roof. Where the laser of 2025 calls
the top "ground" (no roof), it is ground here too. One list for all layers, `tops_places.json`: a place by a point in the house (`whole`: all of it; else the part that is ground), by
an outline (`poly`; with `deck` the points filed as building count as ground: a car park on a roof, level with the street) or by a point between houses (`free`), with the reason. `tops.py` measures it into `tops.json`: level by level the outline, the heights (like `laser25.json`) and
the walls round it (line on the step the laser shows, foot and top per point; `drop` = parapet, `r` = railing seen). By hand: `add` (a wall; with `free` it stands on the ground and holds up none, like the panel over a gate: without it the ground behind rose to its top), `foot` (wall, point, height), `straight` (m: small bends of the outline left out).

    LASER=<folder of pts.npy cls.npy off.npy> PREPARED=<pickle of the houses as filed> .venv/bin/python pipeline/terrain/tops.py [name ...]      # 16 s for all

- `ground()` / `open_ground()`: the outlines are no house for the ground, the walls and the streets. `clear()` in `buildings/build.py`: a house that is all garden goes, its number
  stays empty; from the others outline, roof and walls of that part go. It runs after
  `closed_shells()`, which needs the whole outline (three houses had lost theirs), and the numbers in `laser_2025.json` go by the houses as filed. `keep`: pavilions that stand on a top. `join()` in `walls/build.py`: the walls; older ones placed by hand stay
  before them (`one_per_step`), `replaces` names those that go.
- `survey_fixes.apply()` lays the tops last: the sunken garden beside the museum of Plateforme 10 was filled in by an older fix.
- Gates (`buildings/gates.json`) stand in these walls (`shopfronts.mjs`); the wall's foot goes down to their drive.
- What lies on them: `pipeline/cover/tops.py` (lawn, paving, beds), `pipeline/trees/tops.py` (trees the measuring took for things on a roof), bays in `roads/street_survey.json`.
- Left as houses on purpose: roof gardens nobody gets up to that stand under a mapped roof (627, 877 m2), the hospital's, closed inner courts, building pits of 2025.
- Test: `test/tops.test.js`.

## Where the drawn ground is off the laser (w19, `tools/ground-off-laser.py`)

    .venv/bin/python -W ignore tools/ground-off-laser.py <folder of pts.npy cls.npy> [lines] [--data <data folder>] [--all]      # about 10 s

draws the ground as the game does (`tools/drawn-ground.mjs`), compares every square metre outside houses with the laser of 2025 and lists the places more than 1 m off, the largest first.

- **Made-up ground.** Under a bridge swisstopo fills in points of class 2: a grid of exactly 25 cm, laid between the abutments. They are recognised by that grid and left out. Do not measure from them:
  under the Pont Chauderon the real points at both edges show the floor, the filled ones hide the wall.
- What the game draws over the ground (bridges, jetties) or cut into it (stairs, the round stair at the Flon, ways down to the metro) is no error either.
- `off_laser.json`: places where the game is right, with the reason (building pits and trenches of 2025, roofs filed as ground, the empty pool, a terrace over a drive). Add to it only after a look at the photo and the points.
- Mended with it: 22 terraces and courts on garages between houses (`tops_places.json`, from `maupas-garages-n` on), the level yard under the Pont Chauderon with the wall of 9 m along its west side
  (`chauderon-pont` in `laser25.json` and `walls/northwest.py`), and single corners of the grid (`path_levels.json`, `hand`).

## The ground points of 2025 (w19, `ground25.py`)

The bare-earth survey of 2021 smears the ground at walls and house fronts over 2 to 3 m and misses what was built since: beside houses 13 % of the grid was more than 1 m
off. `ground25.bin.gz` holds the ground points of the 2025 laser as half-metre cells, wherever they differ by 0.25 m or more from the survey of 2021 and join ground on which both
agree without a step. `surface.bare()`, `survey_fixes.apply()`, the raw grid of `condition_corridors.py` and `walls/build.py` lay them over the survey first; hand-made areas
(`REBUILT`, `laser25.json`) come on top. A second mask holds the cells the laser saw under eaves and trees (`seen()`): `refit.py` trusts the ground there.

- Along a street the smoother of the two surveys wins: building sites (Rue de Genève, Rue des Fontenailles, Chemin de Montmeillan) were open pits or heaps on the day of the flight.
- `TAKE` and `LEAVE` name the few places decided by eye on the aerial photo.
- `SITES` are outlines of the building sites of 2025 off the streets (the pit at the station; a car park north of the Avenue du Léman, dug up): nothing is taken there, or the tunnel under the tracks ends in the pit. `surface()` answers with the ground of 2021 there where it is lower than that, so no other step sees the pit either (house fronts did).
- `HANGING`: pavements on brackets. The laser saw the ground under them (Avenue Benjamin-Constant, 7 m lower), so its cells there are passed over on reading and the survey of 2021 holds.
- Made with `ground25.py <points.npy> <classes.npy>` (a minute; needs `data-raw/` and the current streets and footprints). `test/ground25.test.js` holds the game's ground to it.
- `refit.py` never takes ground from beyond a wall, and a vertex beyond a wall is not held at a way's level (Rue Pierre-Viret: the path at its foot had been lifted by 7 m).
- Two builds of the same sources give the same ground (w20). On the grid two points are often equally near, before a front and behind it, and which one a
  spatial index names first hangs on all its other entries: a change at the edge of the map moved 900 corners elsewhere, by up to 8 m, and about 60 spots
  beside houses jumped between two levels from build to build. Whoever takes "the nearest" here sets the order for equally near ones by something that lies
  at the spot itself: in `refit.py` no house and no wall between, then the height nearest to the older survey, then the place; in `fronts.py` the houses come
  in a fixed order, each from a fixed corner on. To see whether a step keeps to it: run it twice, once with a hut more at the edge of the map.

## Level ground up to the face of a wall (w19)

`terraces.py` runs at the end of `condition_corridors.py`, after the last fit to the half-metre survey: that survey is rounded at an edge, and a grid
vertex right behind a wall took a height between both levels. Where the ground beyond the vertex is level and on the wall's own level, the vertex gets it.

`given()` before that takes the walls whose foot and top were set by hand from the laser (`LEVELS`, record `l`): the vertices nearest to the face (2.3 m) get the top behind it
and the foot before it, where the survey of 2021 had both levels smeared into one another. Only the drawn walls with levels do this, and only against the wrong side: ground that
climbs on behind a wall stays. Behind `ouest777`, beside the rails, it lay 2 m deep. A vertex of a way moves only if it is off by more than half the wall (and 1.5 m): it lies on the wrong side's level then.

## Trails as steep as the ground (w19)

A way's profile is held to the slope it has over 20 m, 28 % at most. Footpaths, paths and tracks down a slope are steeper than that over a few metres: held to 28 % the bends in the Vallée de la
Jeunesse lay 1 m in the hill above and lifted the level path they meet below by 1.6 m. `trail_grade()` gives them the slope the survey has over 8 m, 50 % at most, but not where that is a step.
Between two vertices of trails the 2-D limit lets the ground fall as it does in the survey (`bank` in `lipschitz2d()`), and past its ends a trail goes on as steep as it came when it is smoothed.
Pavements, crossings and streets keep their limits.

**A street does not reach through a wall (`terraces.py`, `across`, w19).** The band of a street is up to 5 m wide on either side and took no notice of a wall in it: behind the wall lay a pit at every
other vertex. Beside a wall with given levels (`l`), a vertex the survey has on its side's level goes back to the survey if the bake moved it by more than a metre.

## The islands of the roundabouts (`roundabout_ground.py`, w20)

The laser took flower beds, low bushes and the stone ring at the Croix-d'Ouchy for ground: behind the kerb the 2 m grid jumped up by as much as 60 cm, and the kerb and the
asphalt went up and down with it (kinks of up to 23 cm). The last step of `condition_corridors.py`, also runnable alone on the shipped grid: a skin is stretched over each island
from the corners of the street round it; within 2 m of the kerb the ground lies on it, further in the mound may rise as measured, at most 45 cm per metre. Under a model
(`model` in `pipeline/roads/roundabouts.json`) the ground is the skin itself; islands that are only painted stay as they are. Test: `test/streets.test.js`.

## The bed of the tram (`tram_bed.py`, w20)

The laser flew over the Rue de Genève while the tram was being built: trenches and heaps lay where the slab with the rails lies today, and the rails went up and down with them (47 cm over
16 m). Very last step of `condition_corridors.py`, also runnable alone: one bed under both tracks, level lengthwise as far as 50 m of street say (heaps and holes do not count), tilted by 2 % at
most; from 2 m beyond its edge the ground runs into that of the lanes over 3 m. Where the tracks lie comes from the map (`metro.json`). Test: `test/tram-stops.test.js`.

## The beds of the railway (`rail_beds.py`, w30)

Last of all. The survey has every heap of ballast, planks laid across the tracks and the waggons that nobody took out of it: bumps of 5 to 50 cm. The rails follow the ground smoothed
along each track, the bumps stayed in the grid, and on 2.8 km of the 26 the ground came up between the sleepers. Each track gets a line: the middle of its bed, dips narrower than 29 m
closed (a road passes under it), bumps narrower than 21 m cut, smoothed over 6 m. No corner of the grid within 2.9 m of the axis lies higher than that line less 3 cm. Nothing is raised. Left alone:
what stands 1.6 m higher (a deck, the hill over the mouth of a tunnel, the car park over the east end of the yard) and, beside the bed, corners behind a wall or under a road.
Tracks: `public/data/rail/rail.json.gz`, x and z only, so nothing runs in a circle. Test: `test/rail.test.js`, "no ground comes up".

## The ground in front of houses (`fronts.py`, w19)

A cell of the 2 m grid that a house front runs through has corners before the front and corners inside the house. Where the two lie on different levels the
ground crossed the front as a slope: a tooth of ground over a door, or a trench at the foot of the wall, at thousands of places. One rule for every front, the last
step but one of `condition_corridors.py` (only the paths beside open stairs come after it):

- **`corners()`**: a free corner of the grid before a house takes the surveyed ground, where it is more than `OFF` away from it. What both half-metre surveys see
  comes first, then the level before the nearest front (under the eaves the older survey makes up its ground), then the older survey where it is level. A corner on a way
  (that carries at least half of a way), one another stage laid on purpose, one within `SMEAR` of a wall, and anything that would stand more than `KERB` over a way beside it stay.
- **`mounds.py`** (w20), between the two: a raised bed, a landing before a door, the corner of a small terrace are up to 40 m² that stand higher than everything one can walk to
  from them. Without a wall or stairs of its own the 2 m grid draws such a patch as a heap of earth against the house. It comes down to the level at which it meets the ground
  around it, the fronts beside it too; walls and houses are borders, ways and what was set by hand stay. A patch more than 2.5 m high is a yard or a terrace: it stays and the log
  names it. To keep a raised bed, give it its wall (`pipeline/walls/yards.json`). Heaps near streets that no wall holds: 308 before, 119 after (over 1 m high: 101 and 53).
- **`cells()`**: a corner hidden inside a house takes the level of the ground before the fronts round it. Where it stands between two levels, or on a way that ends at
  the wall, one height cannot serve both sides. The cells on the other side get heights of their own for it, in `public/data/walls/fronts.json.gz`
  (`src/world/walls/fronts.js`; `cut.js` puts them into the same list as the cells along walls, so the wheels and the picture have the same ground). The step between
  two such cells lies inside the house. A cell that a thin house parts gets one line inside the house and heights for each side.
- **Low roofs** (`under_roof()`): where the ground outside is higher than the roof (garages built into a slope), a hidden corner stays `UNDER` m below that roof (the roof of the game may lie lower than the real one; not where a cell beside it has to do without heights of its own) and the
  ground before the front ends on a line `BEHIND` m inside it. Without this the garden came out through the tiles.
- **Exceptions by hand:** `KEPT` (the edge of the cathedral's terrace) and `SEEN_INTO` (the pool hall of Mon-Repos: the ground inside must stay under its floor).
- No own heights where a wall runs through the cell (`cut.js` has it), at decks, passages and open stairs (`closed_to()`). A deck more than `HIGH` over the ground both surveys see before the front closes nothing (w20: under
  a footbridge 10 m up two cones of rock stood before the windows).

`house_check.py` measures it (`--fronts none` leaves the cells out). What stays is mostly a front at a way whose measured level differs from the ground at the wall, a wall in the same cell, and ground
that falls by a metre or two within a metre of the front. Test: `test/fronts.test.js`.
