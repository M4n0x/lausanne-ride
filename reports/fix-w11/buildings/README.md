# Round 4 (w11): buildings

The before image is the inspector's own shot, `F.image` in `reports/visual-qa/w11/by-owner.json`. The after shot is `after/<id>.png`, taken at the inspector's teleport `[x, z, heading]` on a static build served on port 4303. Side-by-side sheets are in `sheets/<id>.png` and `sheets/page-*.png`.

## Pipeline changes (`pipeline/buildings/build.py`)

1. **Ground slabs.** An open structure has no collider: a canopy, `Offenes Gebaeude`, `Flugdach` or similar.
   - An open structure whose roof median lies less than 1 m above the terrain is dropped whole. Examples are car-park and plaza lids at street level.
   - A `Flugdach` whose walls reach more than 20 m below the terrain is also dropped whole. That is the lid of an underground structure whose real top is a park or esplanade.
   - In the remaining open structures, roof triangles less than 1 m above the terrain are dropped (257 triangles).
   - The dropped list is written to `data-raw/buildings/build/dropped_slabs.json`.
2. **Overhang slabs.** Roof triangles of walled buildings more than 1 m outside the footprint and more than 1.5 m above the ground now get an underside 0.2 m lower and an edge fascia. This affects 162 roofs (+7,206 triangles).
3. **Carried over from round 3**, now part of the current build:
   - canopy undersides and fascias;
   - skirts under floating roof edges;
   - posts at 1.5 m;
   - instanced street doors;
   - MCBA grey.

**Follow-up: colliders regenerated.** This rebuild uses terrain's new `height.bin` (stages 15 and 16). The colliders were regenerated from it, so they are no longer byte-identical: 310 of 2,812 footprint ids changed, and 1012 shrank to its pool hall.

For trees: `test/trees.test.js` "no tree inside a building footprint" now fails on 6 trees. Please re-run tree placement against the new `footprints.bin.gz`.

### Footprints removed, for terrain

The terrain agent may have raised mounds under these during stage 9 and may need to re-bake.

| Footprint | Centroid (x, z) | Kind |
|---|---|---|
| 1038 | (−589, −587) | `Flugdach`, the Montbenon esplanade lid, walls −24 m |
| 2759 | (−1277, −312) | `Offenes Gebaeude` |
| 2761 | (107, −1211) | `Offenes Gebaeude` |
| 2763 | (−44, −1127) | `Offenes Gebaeude`, the Riponne car-park roof |
| 2768 | (740, −860) | `Im Bau` |
| 2807 | (−224, 717) | `Offenes Gebaeude` |

## Per finding

| id | status | note |
|---|---|---|
| flon-w11-04 | fixed | The Montbenon ceiling (1038) is gone. |
| oldtown-w11-07 | fixed | The Riponne slab (2763) was dropped. |
| oldtown-w11-04 | improved | The ceiling no longer shows at the teleport. It is Terrasse Jean-Monnet, open structure 800: a real deck over arcades, with walls 9 m below. The mounds under it are for terrain. |
| ouchy-w11-05 | improved | The kiosk overhangs now have a 0.2 m underside and fascia. The teleport shows them only at the frame edge. |
| slopes-w11-06 | improved | Canopy 2795 now has an underside, a fascia and posts, but still reads as thin. The rail-yard deck is not mine. |
| stfrancois-w11-01 | fixed (`after2/stfrancois-w11-01.png`) | Footprint 1012 is the Mon-Repos car park and pool, with the park on its roof. Terrain stage 16 lifted the ground to its roof (`roof-parks.json`). Buildings now drops flat roof pieces within 0.5 m of the ground (1,322 triangles). On the rebuild, open_ground shrinks the 1012 collider from 6,485 to 497 m², so the park is rideable. For terrain: stone-textured spikes stand along the footprint edge at the back of the park. |
| oldtown-w11-05 | not fixed | The corridor with a ceiling is a passage shell cut through footprint 515 for an OSM passage way, which is by design. The other dead-ends are listed for roads below. |
| gare-w11-08 | not fixed | The upper boxes are LOD2 parts of 1503 and 1475 with no walls under their floor; the skirt rule doesn't apply because their edges aren't above the wall top. |
| stfrancois-w11-04 | not fixed (`after2/`) | It still shows with only sky, terrain and buildings rendered, so the wedge is buildings geometry. It is not a downward roof face: all roofs already face up after `orient_outward`, and no source roof or wall triangle near it is low and slanted. It lies in the upper façade plane over the recessed ground floor. I suspected the wall foot being dragged down at overhang soffits; that is now guarded (45 vertices kept up), but the wedge stays. Still open. |
| stfrancois-w11-05, gare-w11-10, stfrancois-w11-11, oldtown-w11-14 | not fixed | The footprints don't overlap. These are near-vertical roof faces and coplanar parts inside a single LOD2 block (1553, 1597, 845, 656, 643). |
| gare-w11-06 | not fixed (`after2/`) | Reproduced: triangular sky holes at the top of the archway soffit over Rue de la Grotte, in footprint 1131. Not fixed. |
| flon-w11-09 | not fixed | Not investigated. |
| slopes-w11-07, flon-w11-11, ouchy-w11-03 | for roads | OSM passages (`tunnel=building_passage`, `covered=yes`) are already opened through the buildings. The remaining footways run into walls and should be re-routed. |
| slopes-w11-14, oldtown-w11-09 | not done | Low priority. |
| gare-w11-01 | left | Assigned to a hero agent. |

## Tests

- `node --test test/buildings*.test.js`: 17/17 pass.
- Follow-up `npm test`: 327/328. The only failure is the trees test above.
- Earlier `npm test`: 319/325. These fail:
  - Tour Bel-Air "< 50 ms" in hero-flon: a timing assert. It passes on its own (9/9).
  - crowd, parked cars ×2 and trees ×2: not my area.

## Budget

- Buildings mesh: 574,451 triangles (+9.6k versus round 2); `buildings.bin.gz` is 4.34 MB.
- `details.bin.gz` is 534 KB, because of the 13.9k doors.
- Draw calls: +2, for the instanced door frames and door leaves.
- No per-frame allocations.

## Last pass

| id | status | note |
|---|---|---|
| flon-w11-02 (ramp through block 800) | done, not checked in a shot | Way 363725083 has no covered/tunnel tag (footway, `layer=1`). New rule: walled `Offenes Gebaeude` blocks (no collider) open render-only passages for every way that runs through them, with walls cut, a ceiling and a floor. That makes 14 passages. My teleport lands on the terrace deck, so I haven't seen the ramp from inside. |
| gare-w11-09 | fixed (`after3/gare-w11-09.png`) | Canopy 2756 (72 m²) stood on one post. New rule: a roof-only canopy over 25 m² that gets fewer than 2 posts is dropped. 27 canopies are dropped by this rule, so look for missing shelters. Canopies within 8 m of a metro entrance are dropped too (2802, Jordils). |
| oldtown-w11-17 | fixed (`after3/gare-w11-10.png`) | A façade along a street with more than 1 m of fall now starts its ground floor at its highest street point. Shop windows, arches and fascias no longer go under the uphill pavement; downhill the plinth grows. This applies to 8,259 façades, whose floor lines no longer align with the building's other façades. **For signs:** the floor lines have moved, so re-run `pipeline/signs/floorlines.mjs` and the sign bake. |
| stfrancois-w11-04 | not fixed | `reports/facades/ray.mjs` hit the wedge on the west wall of footprint 896 at x = 189.4 (z −745…−742, y 493–499). In the source that wall is one plane from 490 to 507 m, fanned around a centre vertex at (y 498.76, z −742.11). The wedge is a fan triangle that remains after a passage cut, because `cut_walls` clips per triangle. The fix would be to clip the wall plane in 2-D (along the wall, up) against the corridor. That isn't quick, so I stopped. |
| gare-w11-06, flon-w11-09 | not fixed | No time. |
| oldtown-w11-11 (robot) | done | Added the 28 Rumine indoor ways to `reports/buildings-fix/exclude-ways.json`. A robot start-up check shows "excluded 44 ways (44 listed)". |

- **Other changes:** a new `height.bin` (terrain run58). Doors: 17,193. Awnings: 5,981.
- **Ground slabs dropped:** 1038 (Montbenon) and 2763 (Riponne), as before, plus 2759, 2768 and 2807. 2761 is now dropped by the canopy-post rule instead. The full list is in `data-raw/buildings/build/dropped_slabs.json`.
- **Colliders:** regenerated on the new terrain in the follow-up pass, and unchanged since.
- **`npm test`:** 327/329. The failures are the hero-flon triangle budget and trees "enough trees… on the ground". Both are other owners' and still being worked on.

## Regression fix: Montbenon (gare-w11-05)

Footprint 1038 had been dropped whole by the "Flugdach with walls 20 m deep" rule. It is a real building: its 19 m façade faces Allée Ernest-Ansermet.

- **New rule:** an open structure is dropped whole only when it is fully buried, meaning no wall vertex stands more than 2 m above the terrain. Otherwise its walls stay and only the roof pieces near the ground go: those less than 1 m above the terrain, or less than 4 m for a deep esplanade lid like 1038, so no ceiling remains over the park.
- **Re-checked:** 1038 is kept, with its façade. 2759, 2763, 2768, 2807 and the metro canopy 2802 are buried or have no walls, so they stay dropped.
- **Shots:** `after4/compare-after.png`. On the left, gare-w11-05: the building is back. On the right, flon-w11-04: the rider is on the park with no ceiling.
- **Footprints:** `footprints.bin.gz` is unchanged (byte-identical), because 1038 has no collider. No terrain re-bake is needed.
- **For walls:** a low grey block stands in front of the restored Montbenon façade near the street (gare-w11-05, by the hedge). If that is the 6 m plateau-rim drop wall, please remove it along footprint 1038's downhill façade, since the building's own wall now closes the rim.
- **Tests:** `CI=true npm test` passes 330/330.
