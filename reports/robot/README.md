# Robot cyclist — where riders get stuck

Generated 2026-12-22T19:37:23.051Z by `node tools/robot.mjs --out reports/robot` in 16.1 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 778.1 | 12074 | 152155 s | 553 | 245 | 6031/6037 ways (99.9 %), both directions 99.7 %, 302.6/302.9 km of way; 57 teleports to disconnected ways |
| explore | 45.1 | 98 | 7391 s | 18 | 12 | 24 rides × 240 s, seed 1, legs {"node":30,"square":42,"cut":26} |
| docks | 33.4 | 63 | 5589 s | 30 | 16 | 63/63 dock→dock rides arrived |

## Counts (148 actionable spots of 315 clusters, 597 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 66 |
| ledge | 70 |
| fall-through | 5 |
| water | 7 |
| unclimbable | 0 |
| stuck | 0 |

| suggested owner | spots |
|---|---:|
| buildings | 51 |
| roads | 0 |
| bridges | 34 |
| props | 1 |
| trees | 0 |
| docks | 0 |
| terrain | 62 |
| physics | 0 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | ledge | terrain | -354.7 | -837.7 | 480.7 | 4 | 4 | (unnamed) — footway 363725083 | step 1.86 m |
| 2 | ledge | terrain | 210.5 | -523.8 | 496.9 | 4 | 4 | (unnamed) — footway 1148049227 | step 0.65 m |
| 3 | wall-on-way | bridges | 79.2 | -705.7 | 489.4 | 4 | 4 | Ruelle du Flon — footway 298634583 | railing `chain/375289921` crossing the way |
| 4 | ledge | bridges | 172.6 | -806.8 | 510.1 | 4 | 4 | (unnamed) — footway 347619285 | step 0.62 m (deck seam) |
| 5 | wall-on-way | buildings | -1 | -1028.7 | 510.8 | 4 | 4 | (unnamed) — footway 956209888 | building `building:621` crossing the way |
| 6 | ledge | terrain | 231.2 | -728.7 | 513.4 | 4 | 2 | Pont Charles-Bessières — unclassified 5119053 | step 1.02 m |
| 7 | wall-on-way | buildings | 463.6 | -630 | 511.6 | 4 | 0 | (unnamed) — footway 304691295 | building `building:1012` crossing the way |
| 8 | wall-on-way | bridges | -221.1 | -725 | 492.4 | 3 | 3 | Ruelle du Grand-Pont — pedestrian 1253965727 | railing `outline/934480363` crossing the way |
| 9 | wall-on-way | buildings | 4.8 | -1040.3 | 511.7 | 3 | 3 | (unnamed) — steps 956209887 | building `building:621` crossing the way |
| 10 | wall-on-way | buildings | 553.4 | -1436.9 | 581.1 | 3 | 3 | (unnamed) — footway 1178132385 | building `building:2758` crossing the way |
| 11 | ledge | terrain | -903.3 | -1204.5 | 502.1 | 3 | 3 | (unnamed) — steps 411343372 | step 0.89 m |
| 12 | ledge | terrain | -286.9 | -220.3 | 440.5 | 3 | 3 | Passage des Saugettes — residential 26367629 | step 3.16 m |
| 13 | ledge | bridges | -100.6 | -532.8 | 492.6 | 3 | 3 | (unnamed) — footway 414813230 | step 0.76 m (deck seam) |
| 14 | ledge | bridges | 21.3 | -1016.3 | 514.2 | 3 | 3 | (unnamed) — footway 110450763 | step 0.68 m |
| 15 | ledge | terrain | 234.2 | -526.3 | 501.2 | 3 | 3 | (unnamed) — footway 1148049227 | step 1.14 m |
| 16 | wall-on-way | buildings | 851.6 | -351.3 | 508.7 | 3 | 3 | Chemin de Monribeau — service 332563640 | building `building:1286` crossing the way |
| 17 | wall-on-way | buildings | -637.8 | -997.1 | 489.3 | 3 | 2 | (unnamed) — footway 1492555156 | building `building:679` crossing the way |
| 18 | ledge | terrain | -1119.4 | -1304.7 | 489.8 | 3 | 2 | (unnamed) — footway 1358627124 | step 0.81 m |
| 19 | ledge | terrain | 69.3 | 96.5 | 440.7 | 3 | 2 | (unnamed) — path 53289878 | step 1.11 m |
| 20 | wall-on-way | buildings | -102.8 | -524.3 | 486.7 | 3 | 1 | (unnamed) — service 96439734 | building `building:1124` crossing the way |
| 21 | fall-through | buildings | -136.9 | -652.6 | 490.3 | 2 | 0 | (unnamed) — steps 1017426240 | inside building `building:971` |
| 22 | fall-through | buildings | 345.7 | -333.4 | 482.1 | 2 | 0 | (unnamed) — footway 48473261 | inside building `building:1361` |
| 23 | water | terrain | -566.7 | 951 | 372.1 | 2 | 0 | (unnamed) — footway 68906789 | water |
| 24 | water | bridges | 596.4 | 1037.5 | 372.2 | 2 | 0 | (unnamed) — footway 24838233 | water |
| 25 | ledge | bridges | -252 | -769.4 | 491.8 | 2 | 2 | (unnamed) — footway 1068999150 | step 1.3 m (deck seam) |
| 26 | ledge | terrain | -202.4 | -765.5 | 487.0 | 2 | 2 | (unnamed) — footway 934480369 | step 1.54 m |
| 27 | ledge | terrain | 167 | -799.5 | 505.6 | 2 | 2 | (unnamed) — footway 916821925 | step 1.03 m (deck seam) |
| 28 | ledge | bridges | -915.3 | -1213.7 | 499.8 | 2 | 2 | (unnamed) — footway 53636725 | step 0.63 m (deck seam) |
| 29 | ledge | bridges | -240.9 | 579.1 | 396.5 | 2 | 2 | (unnamed) — footway 344984078 | step 1.39 m (deck seam) |
| 30 | wall-on-way | buildings | -748.1 | -512.9 | 443.2 | 2 | 2 | (unnamed) — steps 1077688689 | building `building:1099` crossing the way |

## Docks

63/63 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").


## Screenshots of the top spots

Looked at by the robot agent on 2026-12-22 (ranks from the default run, seed 1). Each spot has a chase-camera shot (`NN-….png`, the bike placed a few metres before the blocker, facing it) and an oblique view from above (`NN-…-above.png`). If you re-run after fixes, re-run `node tools/robot-shots.mjs` too; the ranks move.

| # | spot (x, z) | what blocks | suggested fix |
|---:|---|---|---|
| 1 | (0.7, −1032.4) footway 956209884, Palais de Rumine | The footways run into Rumine's open inner courtyard. It renders as open paving, but it sits inside the collider ring of `building:621`. The pipeline's hole-split pieces (seams at x = −13.4 and 12.4) also cover it, so `insideSolid()` is true and the split seams act as walls. | **buildings**: keep courtyards out of the collider pieces |
| 2 | (100.7, −740.1) footway 375289922, Rue Centrale | The pavement footway runs into the corner of `building:893`: the footprint sticks out over the pavement (above view: bike against the façade). | **buildings** |
| 3 | (−795.7, −848.7) Pont Chauderon (secondary 23407531) | Two railing pieces of deck `chain/83629360` stand across the carriageway in the middle of the bridge (clear in both shots). These are the parapets of a deck chain that covers only part of the road width. | **bridges** (roads agent): no railings inside the roadway |
| 4 | (406.6, 532.3) Chemin du Pont-du-Diable (path 24717844) | At the bridge head the path is blocked by `building:2441`, a small swissBUILDINGS3D structure (abutment / hut) standing on the path. | **buildings** (drop or lift it) or **bridges** |
| 5 | (109.7, −738.9) service 69720414, Rue Centrale | The service road enters `building:893` through a passage that was not cut from the footprint. | **buildings** |
| 6 | (454.0, −643.5) footway 304691295 | The footway reaches the façade of `building:1012` on a steep paved bank (the shot shows a 38 % grade). No passage is cut. | **buildings** |
| 7 | (−141.4, −586.8) Rue du Petit-Chêne (pedestrian) | 1.3 m step in the DTM in the middle of the pedestrian street, along the building line (wavy paving in the shot). | **terrain** |
| 8 | (57.0, −839.9) footway 916821925, Rue Pierre-Viret | A props `fence` segment crosses the footway at the bend (railing visible on the left). | **props**: filter fences against footways too |
| 9 | (−640.5, −996.2) steps 1492555155 | The steps run straight into `building:679`; the stair texture shows at the building's foot. | **buildings** |
| 10 | (−646.2, −922.6) footway 25869607, Rue de Genève | A railed ramp passes under a building bridge (`building:741`) whose footprint goes down to the ground and closes the alley. | **buildings**: yMin of overpass parts |
| 11 | (−201.8, −1023.7) footway 1364600445, off Rue du Valentin | The footway climbs into `building:569` (stone stair / terrace block) and ends at its wall. | **buildings** |
| 12 | (−955.4, −988.8) footway 1060258414 | The paved path ends against `building:666`. | **buildings** |

Patterns worth fixing in bulk:
- **Buildings (≈ 215 spots)**: passages and arcades are not cut from the footprints, and overpass or courtyard parts reach the ground.
- **Terrain (≈ 400)**: DTM steps of 0.6–1.5 m along the building lines and on stairs. These are mostly `ledge`. 68 `unclimbable` spots on footways/paths are DTM ramps steeper than e-assist can climb (≈ 30 %).
- **Physics (≈ 120)**: 110 of them are steps that are too steep to pedal up even with e-assist (category `unclimbable`, way kind `steps`). This is a design decision: steps ridden uphill always stall.


## In-game autopilot (`?robot=<seed>`)

Last check (`node tools/robot-browser.mjs --seconds 60`, http://127.0.0.1:5223/?robot=1): 358 m ridden in 60 s, 2 routes, 0 hops, 0 problems {}, 0 page errors, 59.9 fps. Screenshots: `autopilot-20s.png`, `autopilot-40s.png`, `autopilot-60s.png`. In the page: `window.__game.robot` → `{ stuck: [...], distance, time, summary(), clusters() }`.

## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`).
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
