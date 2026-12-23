# Round 5 fixes: terrain

Sheets: `compare/<id>.png`, round-4 build on the left (`/tmp/fix4-terrain`), this round's build on the right
(`/tmp/fix5-terrain`), served on port 4302. The views are in `views.json`, at the inspectors' teleports. The w12
findings have not arrived yet, so this round covers the open round-4 items.

## Façade wedges (systemic)

The metric is `pipeline/terrain/facade_check.py`. It now also skips samples whose 1.5 m or 3 m point lies in another
footprint (a neighbour closer than 3 m leaves no street to compare with), so its numbers differ slightly from the
round-4 report.

| | round-4 start | round-4 final | now |
|---|---|---|---|
| wedge share (> 0.1 m) | 14.3 % | 7.9 % | **7.0 %** |
| > 1 m | 4,305 | 1,983 | 1,968 |
| > 2 m | 1,527 | 763 | 757 |
| buildings with a wedge | 3,183 | 2,842 | 2,779 |

Files: `facade-check-w11start.json` and `facade-check-now.json`.

**Change.** Stage 15's inner ring now also seals riding corners that reach one vertex into a footprint. These are
sidewalk corners under the wall: the building collider keeps riders out, so lowering them is safe. Only corners near
real passages (riding cells two or more cells inside the footprint) are exempt. The drop is capped at 0.15 m
(`FS_RIDE_DROP`), because 0.3 m broke the corridor test (steps ≤ 0.3 m on ≥ 96 % of ways). 108k vertices are sealed,
up from 94k.

**Tried and reverted.** A two-ring outer seal (vertices up to 2.3 cells out, reference 2.9–4.3 cells) measured worse:
9.8 %. It lowers the 3 m reference ground too.

**What's left:**
- About 70 % has its highest triangle vertex in free ground outside the wall. These are terraces, plinths and garden
  banks 1.5–4 m high hugging the façade (above `FS_MAX` 3 m), or a neighbouring building 2–3 m away.
- 15 % is way riding cells, whose level belongs to the road profile.
- 13 % is passages.

Most of the over-2 m cases are walls-agent territory (garden walls and terraces).

## Findings

| id | status | note |
|---|---|---|
| gare-w11-05 | improved | No façade wedge at the pose. The retaining wall on the right is now the walls agent's clean face. |
| oldtown-w11-02 | not fixed (walls) | The green mound beside the bush on the right is new since round 4 and comes from stage 12, the walls agent's. No terrain change of mine is near it. |
| slopes-w11-10 | not reproduced | The pose puts the rider against a wall in both builds. The façade metric covers Montchoisi with the rest. |
| stfrancois-w11-07 | not fixed | The "cobble mound" is the hillside in a 4 m gap between two buildings at the end of the alley. It rises 5–7 m within 6 m of the alley (alley at 479.9 m, bank at 485–487 m), which is beyond `FS_MAX` (3 m) and `AP_MAX` (3.5 m) by design. It needs a retaining wall or stair (walls); flattening it would cut a 7 m trench. |
| flon-w11-03 | improved | The pit is now walled (walls agent), and the shaft is unchanged since round 4. Still an open stairwell. |
| slopes-w11-02 | fixed | The metro grade-limited the opened run, so the rails at the new portals dropped to 402.9–403.7 m, under 4–8 m of ground. Stage 10 now cuts up to `MB_PORTAL` = 8.5 m within 60 m of a portal (was 5 m). At every opened track point the ground is now within 0.15 m above the rail; at i=36 / i=368 it lies 1.2–1.9 m below it. The trench reaches the portal and the portal box is visible at its end (`compare/slopes-w11-02-cam.png`). |
| oldtown-w11-13 | not mine | The north approach (way 5119054) climbs smoothly in my heightfield, 512.0 → 514.6 m over 20 m. The hump and pyramid are at the deck abutment or the roads mesh, not in the terrain grid. |
| oldtown-w11-23 | not fixed | Out of time. The cathedral terrace stage raises the platform (up to 5 m), and the gap to the Escaliers du Marché is a grass slope. It needs a wall face or a one-cell step there. |

## Robot (`robot/stuck.json`)

Terrain-owned actionable spots: **50** (44 ledge, 5 water, 1 unclimbable). w11-final had 40 (35 ledge, 5 water).

- 14 are new and 5 are gone. None of the new ones lies within 3 m of a vertex this round's seal moved: I checked the
  sealed riding corners near every new spot. Wall-on-way spots dropped from about 48 to 20 over the same period, so
  riders now get further and reach ledges that walls used to stop them before.
- Each ledge sits at a riding cell, and the robot measures it between riding cells at two levels. One way's corridor
  meets another way's corridor or the end of a stair, 1–18 m apart in level (for example 1394931027 at 16–17 m,
  45779956 at 13.5 m). They come from multi-level crossings that aren't tagged as bridge or tunnel, and from 2 m-grid
  corner sharing between ways at different levels. These need roads tagging and profile changes; I didn't change them
  this round.
- Water: the 5 are lake-edge footways and the Bellerive stairwell, all below lake + 0.5 m. A test protects those
  cells.

## Tests

`npm test`: 328 pass, 2 fail, neither from the terrain:
- "render geometry fits the budget": 685,437 triangles;
- "walls: no wall point on a rideable way surface": 3 points (walls).

All terrain-corridor, landmark and camera tests pass.

## Budget

No runtime change.

## Bake order (all under `/tmp/terrain-pipeline.lock`)

run60 (debug), run61 (two-ring test, reverted), run62, run63 (riding seal), run64 (0.3 m cap), run65 (0.15 m cap),
run66 (`MB_PORTAL` 8.5, **final**). Each was followed by `build_quays.py` and `landmarks/build.py`. The final log is
`bake.log`.

## For other owners

- **Walls:**
  - oldtown-w11-02: the green mound by the bush.
  - stfrancois-w11-07: the Louve hillside gap.
  - oldtown-w11-23: the terrace stair gap.
  - The beige spike on the left wall of the M2 trench at Délices.
  - "walls: no wall point on a rideable way surface" fails with 3 points.
- **Roads:** the terrain ledges come from untagged multi-level crossings. The worst are 1394931027 (16–17 m),
  45779956 (13.5 m), 1358629991 (5.9 m) and 53289878 (4.8 m).
- **Metro:** the grade limit lowered the rails at the new portals by 3–4 m. The terrain follows it now, with a cut of
  up to 7.9 m.

## Part 2

The final bake is run79 (log: `bake-part2.log`). Quays and landmarks were re-baked after it. Every bake took
`/tmp/terrain-pipeline.lock`.

### Shots

- Views: `views-part2.json` (teleports) and `views-part2-cam.json` (fixed cameras).
- Before: `p2-before/`, the 09:13 build, which predates the Part 2 changes.
- After: `p2-after/`, built from run77. Run79 has the same terrain as run77, because the run78 experiment was
  reverted.
- Side by side: `p2-compare/<id>.png`.

### Status

| id | status | notes |
|---|---|---|
| stfrancois-w12-01 | **fixed** | Stage 16 now lifts only roof-grid vertices whose 8 neighbours are all on the roof. The 8 m pyramids on the Mon-Repos façade are gone (`p2-compare/stfrancois-w12-01.png`). Lifted: 1030 vertices, mean 4.14 m. Left over: the park edge is a one-cell slope (about 10 m) toward the street, for buildings or walls (below). |
| stfrancois-w12-04 | **not terrain** | Footprint 1012 now consists of small 7–10 m² pieces with ymax 525.5, e.g. the centre at (526.9, −566.3). The cream shaft is one of those pieces, so it is for buildings. |
| flon-w12-06 | **fixed** | Stage 15b: an outer-ring vertex never stands more than 0.3 m above its lowest *riding* neighbour (FS_NB). The 1 m humps at the shop strip are gone. A rule using all neighbours broke the cathedral-terrace test, so it is limited to riding neighbours. |
| flon-w12-07 | **improved** | The Grand-Pont stairs and the door at their top are visible again. The rock slope beside them is the DTM escarpment. |
| gare-w12-07 | **not fixed** | The trench at (−774, −467) remains: riding cells inside buildings ('Br') next to 3 m wedges. Only the foreground rock lump went. It needs the footway clipped out of the footprints (roads/buildings), or a deck. |
| flon-w12-04 | **fixed** | New stage 18, pit fills. The DTM keeps a 7 m deep, 4 × 14 m slot inside a 3 m bowl (about 20 × 28 m) on Place de l'Europe, where a structure was removed. Nothing in the game fills it. A Laplace fill from the rim raises 101 vertices by a mean of 2.28 m, and the plaza is now flat (`p2-after/flon-w12-04-pit-cam.png`; before, see the heights below). |
| oldtown-w12-13 | **not reproduced** | Nothing shows at the QA teleport (57.7, −926.4) in the chase view. The QA shot used the "right" camera. The w11-23 parapet fix from Part 1 still holds. |
| oldtown-w11-02 / oldtown-w12-03 (Curtat) | **fixed** | The footway 713470250 centreline was already smooth. The bump was one riding-core vertex at (457, −873), left at the DTM level (534.2) beside the wall end, 3 m above every riding neighbour (531.0–531.3). New stage 17, riding spikes: a riding vertex more than 0.5 m above all of its (≥ 3) riding neighbours takes their median. City-wide this lowers 179 vertices by a mean of 2.16 m. The step test and all 7 corridor tests pass, and the façade metric improves slightly (CC_NO_RS: 6.91% → 6.86% on the same data). |
| oldtown-w12-03 view (378.8, −1107.8) | **not fixed** | A steep DTM escarpment under the Cité, rendered with the steep-slope stone texture, plus a stair landing that is now clean. This is the systemic façade-wedge class. |
| gare-w12-03 (systemic, n=16) | **not fixed** | Same systemic class. The city-wide metric is below. |

Place de l'Europe heights before the fill:

- slot: 472.3–472.7 (H0, untouched by any stage)
- bowl: 476.4–478.5
- plaza: 479.5–480

### Façade metric (strict gap)

| bake | wedgeShare | > 2 m |
|---|---|---|
| Part 1 | 6.97% | 757 |
| run72 | 6.71% | 716 |
| run74, the same code with CC_NO_RS on newer roads and walls data | 6.91% | 805 |
| **run79 (final)** | **6.85%** | **787** |

- The rise from run72 comes from roads (bridges and decks at 09:26) and walls (1283 → 1279 walls), which re-baked
  in between. Stage 17 itself lowers the metric.
- Tried in run78 and reverted: letting riding edge vertices of the roof park lift too. That fixes the footway ledges
  on 360123305 but adds 79 wedges over 2 m (7–8 m pyramids) back on the Mon-Repos façade.

### Tests and robot

- `node --test test/terrain-corridor*.test.js`: 7/7 pass.
- `npm test` (run77 data): 334 pass, 1 fail. The failure is `buildings-facade-hidden.test.js:92`, "panels 1710 vs
  shopfronts 1755", which is not terrain.
- Robot `--quick`, in `robot-part2/stuck.json`: terrain-owned actionable spots are 51 ledge and 5 water, against 44
  and 5 in Part 1.
  - 6 of the new ledges are on footway 360123305, the roof-park path that hugs the park edge (see run78 above).
  - The rest are scattered single spots: 1068999150, 167167747 Promenade de la Solitude, steps 61123307 and
    others. Earlier rounds saw this kind of route-to-route variance.

### Budget

Heightfield only. No change to draw calls or triangles.

### Notes for other owners

- **buildings:**
  - stfrancois-w12-04: the 1012 shaft pieces.
  - The roof park 1012 has no side walls. Its edge toward Avenue Mon-Repos is a one-cell terrain slope of about
    10 m. It needs a car-park wall along the footprint edge, or the park footway 360123305 trimmed so it doesn't
    run on the edge (that would also clear 6 robot ledges).
- **walls:**
  - A concrete block from a retaining wall that edged the Place de l'Europe pit now stands about 1 m proud on the
    flat plaza near (−283, −748) (`p2-after/flon-w12-04-pit-cam.png`). Please drop it on the next walls bake. The
    terrain pit is gone.
  - The walls data changed between my bakes (1283 → 1285 → 1279 walls). Run79 is baked on the 1279 set.
- **roads:** gare-w12-07: the footway at (−756, −477) runs inside building footprints, which leaves 3 m wedges.
