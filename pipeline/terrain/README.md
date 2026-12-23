# Terrain pipeline

The heightfield (`public/data/terrain/height.bin` + `meta.json`, ARCHITECTURE §4) is both the physics
ground and the rendered ground. Format: u16 LE, height = 300 + v × 0.01, 1250 × 1500 vertices at 2 m,
x0 −1249, z0 −1499.

## Regenerate

```sh
.venv/bin/python pipeline/terrain/fetch_swissalti3d.py     # once: swissALTI3D 2 m tiles -> data-raw/swissalti3d/
.venv/bin/python pipeline/terrain/bake_heightfield.py      # mosaic -> public/data/terrain/height.bin + meta.json
rm -f data-raw/terrain/height.orig.bin                     # only after a re-bake (see below)
.venv/bin/python pipeline/terrain/condition_corridors.py   # ~5 s: rideable corridors, writes height.bin again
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

Known leftovers: ways where the DTM has a real cliff or a structure under the way (e.g. footways
45779956 / 1394931027 near Chauderon, deck ends of Pont Charles-Bessières), ways tagged on top of
other levels without `bridge`, and ~40 ways (0.7 %) where two levels meet inside one 2 m cell and the
step moved rather than vanished.

## Round 2 notes

- The live `meta.json` is merged, not overwritten: any extra field (such as `encoded`) is kept, and `encode_height.mjs` runs after the write if it exists.
- `repair()` (a guarded per-vertex fix for leftover steps) exists but is off (`REPAIR_PASSES = 0`). On the same data snapshot it gave 61 robot terrain spots against 59 without it.
- Spots that aren't the terrain's fault:
  - Path 46532122: the next way, 46532123, is a 2.3 m "bridge" that drops 7 m. That's a bridges data problem.
  - Footway 363725083: it's on layer 1, on the Terrasse Jean-Monnet slab.
  - Footway 1068999148: it's a bridge sidewalk.
- Pont Bessières, west end: the street (way 5119054) and the roads pipeline's own approach deck (`approach/8542795582`, 514.2–514.8 m) both sit at the Cité level, 514–515 m. Only the bridge ways 1576963663 and 919950620 end at 508.7 m. Lowering the pavement by 6 m would cut the street below its approach deck, so the deck end should be ramped up on the bridges side.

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

Result: 285 cells lowered, by 4.9 m on average, across 12 structures. Grand-Pont: 107 cells, mean drop 8.4 m. The table
is in `reports/terrain-fix/condition.json` under `underDecks`. Shots are in `reports/terrain-fix/bridges/compare`.

Guard ground is dropped where at least 70% of a gap or deck-end probe lies on another deck. A deck-to-deck seam, such as
the Grand-Pont and footbridge 934480365, needs no landing. Result now: 319 cells across 12 structures; Grand-Pont: 114
cells, mean drop 9.4 m.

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
