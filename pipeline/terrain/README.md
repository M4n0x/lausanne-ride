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
