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
