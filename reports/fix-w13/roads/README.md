# Roads: round 6 fixes (QA w12 roads findings)

Shots:
- Views: `views.json` (teleport to each finding's x/z/heading) and `views-after2.json` (re-shoots after the last change, plus three spots where the footway fit moved a sidewalk the most).
- Images: `before/<id>.png`, `after/<id>.png`, `after2/<id>.png`. Side-by-side comparisons (before left, after right) are in `pairs/<id>.jpg`.
- Builds:
  - The before shots come from HEAD plus only my bridge-collider change, which is collision-only.
  - The after shots come from the round-6 build in `/tmp/fix6-roads`, port 4305.
- The rule from midway through the round: bridges moved to the bridges fixer, so the bridge robot items are not mine any more (see "handed to bridges").

## Systemic changes (render side, `src/world/roads/build.js` and `markings.js`; no data re-run)

1. **Paint mask: no paint on zebras or stencils.** (stfrancois-w12-13, slopes-w12-11, flon-w12-16, gare-w12-17, slopes-w12-18)
   - What goes in the mask (`PaintMask` in `markings.js`):
     - every zebra: the markings.py zebra lines and the crossing ways drawn as zebras;
     - every stencil glyph: ZONE 30, BUS, bike and arrows.
   - What it does:
     - Lane, centre, bus and cycle lines and parking-bay lines break where they enter a box, with half their width plus 0.25 m clear. The dash pattern keeps its phase.
     - A glyph that overlaps a zebra is not painted. No glyph hits one today: markings.py already keeps them clear.
     - Bus-stop zigzags (`busStopZigzag`) slide up to 12 m along the kerb to clear zebras and stencils. Failing that, they shrink to the longest free stretch of 8 m or more, or are left out.
   - About −3.8k marking triangles.
2. **Foot ways off the carriageway** (`fitFootways`; slopes-w12-14, stfrancois-w12-10). This changes rendering only; `roads.json` is unchanged.
   - **Push:** where a footway, path or cycleway runs within 37° of parallel to a carriageway and closer than the two half widths plus 0.15 m, its points are pushed out to the carriageway edge.
     - The line is densified to 2 m for this, then simplified back with Douglas–Peucker at 6 cm.
     - A point is left where it is if the push would need more than 3 m or would land it on another carriageway.
     - OSM sidewalks are often mapped 2–3 m from the road's centre line, inside our 5.5–6.5 m ribbons: that was the pale prong on Avenue du Grammont.
   - **Cut:** an end of a footway or stairway that still lies on a carriageway is cut back until both of its corners are off it, by at most 8 m.
     - A way that would be cut away completely is not drawn (39 ways, mostly short stairs whose bottom treads lay across a road).
     - Ends where two foot ways meet on the road are kept: they form a crossing (first version tore the Place de l'Europe zebra, fixed).
     - Façade trims from `render.json` still apply first.
   - Totals: 810 ways touched, 345 of them pushed; the largest move is 2.9 m.
3. **Kerbs along asphalt squares** (ouchy-w12-10).
   - `planCurbs` now counts asphalt-square vertices within 3 m behind the carriageway edge as pedestrian ground, as it already did for paver and slab squares.
   - The Quai d'Ouchy (37538271) now has a continuous kerb on the plaza side from x −102 to 11; it used to break between −56 and −2.
   - 2,185 kerb runs, up from 2,077.

## Status per finding

| id | status | images | note |
|---|---|---|---|
| stfrancois-w12-13 | **fixed** | before/, after2/ | The centre line no longer runs through the zebra, and the zigzag slid clear of it (change 1). |
| slopes-w12-11 | **fixed** | before/, after/ | The zigzag no longer runs into the Avenue Fantaisie zebra (change 1). |
| flon-w12-16 | **fixed** | before/, after2/ | The Place de l'Europe bars are whole and lane lines stop at zebras (changes 1 and 2). after/ shows the tear from the first version of change 2, fixed in after2/. |
| slopes-w12-14 | **fixed** | before/, after2/ | The pale sidewalk prong on Avenue du Grammont now runs along the carriageway edge, behind a kerb (change 2). |
| stfrancois-w12-10 | **fixed** (main part) | before/, after2/ | The stair treads that lay across Rue Sophie-Mercier, which were the "sawtooth", are cut back to the road edge or dropped (change 2). I didn't check the Langallerie polygon from the same finding. |
| ouchy-w12-10 | **fixed** (data-verified) | before/, after/ | The kerb now runs between the plaza and the Quai (change 3). The QA view doesn't show the road edge clearly. |
| gare-w12-17 | improved / not reproduced | before/, after/ | Neither shot shows the yellow line crossing the ZONE stencil. The mask now prevents it. |
| slopes-w12-18 | not fixed | before/, after/ | A white bar still meets the "30". No markings.json line is within 1 m of the stencil box; its source is unclear (renderer centre line of a neighbouring way?). |
| oldtown-w12-29 | not fixed | before/, after/ | Zebra over a raised kerb island: not attempted. |
| slopes-w12-09 | not fixed | before/, after/ | Parc de Milan: low stair flights across a park footway. Footway-to-footway overlaps are not touched by change 2. |
| ouchy-w12-22 | not mine | before/, after/ | The view puts the rider inside a covered building passage. |
| flon-w12-10 | not fixed | before/, after/ | The Petit-Chêne step is at the junction of 29992134, 550669833 and 550669836, by a steep DTM bank (490 → 495 m within 6 m). Not diagnosed further. |
| flon-w12-25, ouchy-w12-27, stfrancois-w12-22, gare-w12-16, gare-w12-25 | not fixed | before/, after/ | Pale area patches and material overlays on carriageways: not attempted. |
| flon-w12-19, flon-w12-23, ouchy-w12-29, ouchy-w12-21, slopes-w12-27 | not attempted | before/, after/ | Realism and material findings. |
| ouchy-w12-07, slopes-w12-08 | not mine | before/, after/ | Buildings and walls across footpaths (see round 5). |
| flon-w12-02, oldtown-w12-07, oldtown-w12-06, flon-w12-01, ouchy-w12-15 | done in round 5 | after/ | Shots kept for the record. |

## Handed to bridges

**`src/world/roads/colliders.js` `addJoints`: working, left in place.**
- Deck colliders are rectangles, so the outer side of every bend in a deck had a wedge-shaped hole. On the Grand-Pont east bend, at (−178.8, −681.6), there was 11 m of drop at 1.5 m off the footway.
- A zero-length deck piece, which `groundAt` treats as a disc, now sits at each interior station that bends more than about 1.5°, with the deck's half width. The probe along way 1307019505 has no holes any more.
- About 4k extra deck entries, with no measurable robot time.

**Diagnosis of the robot pier clusters (for the bridges fixer).**
- The riders who hit piers were not falling through holes. They were on the ground following the bridge way's line.
- Ways 1266301414, 1087530964 and 1528719447 at Sévelin lie at or beyond the edge of outline 1265082473.
- The `way/` decks are 2 m wide (half width 1 m) with no railings. The robot rider's lateral error reaches 1.7–2 m, so it rides off the edge onto the slope under the deck, then into the piers.
- The same goes for the water cluster: 24838233, lateral 1.98.
- The robot-2 fall-through at (21.3, −1015.3) is the same thing: 2 m footbridge 110450763, lateral 0.99, 1 s after a teleport.
- Suggestions: give `way/` decks outside any structure a minimum collider half width of about 1.75 m, or railings.
- I traced these with `/tmp/fix6-roads-tools/under.mjs` and `trace.mjs`, which replay the robot's roads run and log riders under decks.

## Robot

`node tools/robot.mjs --quick`:
- `robot-0` (before): 91 actionable, 77 not owned by bridges.
- `robot-2` (after): 69 actionable, 55 not owned by bridges.
- My render changes don't touch collision. The drop comes from other fixers working at the same time, and nothing rose.
- Bridge clusters: 14 → 14 (wall-on-way 10 → 8, ledge 3 → 4, plus 1 fall-through). The bridges fixer is editing `bridges.json`, `roads.json` and `bridges.js` at the same time, so these counts mix both of our changes.

## Tests

- `CI=true npm test`: 345/350 pass.
- `test/roads.test.js`, 2 failures, neither caused by my changes. I checked both with a copy of the tree that has the HEAD `build.js` and `markings.js` plus the current data, in `/tmp/fix6-roads-tools/repo`:
  - **"render geometry fits the budget": 682,529 triangles, over the 680,000 limit.**
    - With HEAD `build.js` and `markings.js` it is 684,875, so my changes save 2,346 triangles.
    - The rise comes from the current `bridges.js` (Bessières model: structure, steel and ashlar groups), which belongs to the bridges fixer.
    - My own bench before the bridges changes landed: 674,273.
  - **"through-tunnels run on the grade": "Barre ribbons drawn"** gives 297 position floats against more than 300 needed, and the same 297 with HEAD `build.js`.
    - Tunnel way 23405137 in `roads.json` changed since HEAD; it now has 3 `ys`. That is the tunnels or bridges fixer's data. It looks like a near-threshold assert.
- Other failures, not roads:
  - traffic: "placement: shipped parked cars" and "simulation … < 1 ms per step", the latter timing under load average 60–150;
  - walls: "no wall point on a rideable way surface".
- The build time for the roads layer is 0.8–2 s when the machine is quiet. The budget test's 3 s limit failed once at load 77 and passed on the next runs.

## Budget

- Road triangles: −2.3k against the same data (markings −3.8k, kerbs +1.2k, footway fit roughly flat after simplification).
- Draw calls: unchanged.
- Per frame: no allocations.
- Load: `fitFootways` takes about 300 ms in Node, once. The mask is built once, and its test costs no measurable time in the build.

## Notes for other owners

- **bridges:** see "handed to bridges". The roads budget test now fails on the bridges.js triangle increase (+10k over my bench).
- **tunnels:** the Barre roads test draws 99 asphalt vertices, just under its 100-vertex assert, after the `roads.json` tunnel change. Re-check whether the approaches are trimmed.
- **buildings / walls:** ouchy-w12-07 and slopes-w12-08 (walls across footpaths), unchanged.
- **traffic:** the paint mask does not move lanes; car paths are unaffected.
