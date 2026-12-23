# Robot cyclist — where riders get stuck

Generated 2026-12-23T13:40:25.620Z by `node tools/robot.mjs --quick --quiet --out reports/review-w15/cathedral/robot` in 27.5 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

Excluded ways: 35 of 69 listed (`reports/buildings-fix/exclude-ways.json`); not in roads.json: 956209884, 956209885, 956209888, 956209890, 956209887, 956209889, 744363587, 744363588, 744363592, 744363593, 744363595, 744363600, 744363601, 744363602, 744363608, 744363609, 744363611, 956197553, 956197554, 956197568, 956209880, 956209881, 744363591, 744363599, 744363605, 744363610, 956197550, 956197559, 956197565, 956197566, 956197567, 956197569, 956209882, 956209883. Limits: a route gives up after 6 hops or 240 s; a failed target is tried 2× at most, and the next route teleports out of the failure spot.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 503.0 | 5881 | 93406 s | 230 | 119 | 5988/5989 ways (100.0 %), both directions 48.1 %, 301.7/301.7 km of way; 50 teleports to disconnected ways; 11 escapes after a failed route, 4 retries, 2 targets given up |
| explore | 4.9 | 6 | 769 s | 3 | 1 | 4 rides × 120 s, seed 1, legs {"node":4,"square":1,"cut":1} |
| docks | 8.0 | 21 | 1382 s | 2 | 1 | 21/21 dock→dock rides arrived |

## Counts (62 actionable spots of 154 clusters, 238 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 22 |
| ledge | 36 |
| fall-through | 0 |
| water | 4 |
| unclimbable | 0 |
| stuck | 0 |

| suggested owner | spots |
|---|---:|
| buildings | 5 |
| roads | 0 |
| bridges | 14 |
| props | 6 |
| trees | 2 |
| docks | 1 |
| terrain | 34 |
| physics | 0 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | wall-on-way | bridges | 78.8 | -707.4 | 488.0 | 3 | 3 | Ruelle du Flon — footway 298634583 | railing `chain/375289921` |
| 2 | ledge | bridges | -254.1 | -767.7 | 484.7 | 3 | 1 | (unnamed) — footway 1068999150 | step 1.4 m (deck seam) |
| 3 | ledge | terrain | -648.4 | -585 | 466.3 | 2 | 2 | (unnamed) — footway 1394931027 | step 0.76 m |
| 4 | ledge | terrain | 523.5 | -563.3 | 506.9 | 2 | 2 | (unnamed) — footway 360123305 | step 0.65 m |
| 5 | ledge | terrain | -1231.6 | -387.6 | 426.7 | 2 | 2 | (unnamed) — service 1361644919 | step 0.92 m |
| 6 | wall-on-way | props | 123.2 | -1259.3 | 515.9 | 2 | 2 | (unnamed) — footway 127678457 | wall `wall` |
| 7 | ledge | terrain | 473.4 | -581.9 | 506.1 | 2 | 2 | (unnamed) — footway 360123305 | step 0.64 m |
| 8 | ledge | terrain | 479.6 | -578.1 | 507.1 | 2 | 2 | (unnamed) — footway 360123305 | step 0.64 m |
| 9 | ledge | terrain | 489.6 | -572 | 502.0 | 2 | 2 | (unnamed) — footway 360123305 | step 1.65 m |
| 10 | ledge | terrain | 508.4 | -560.5 | 502.4 | 2 | 2 | (unnamed) — footway 360123305 | step 0.64 m |
| 11 | ledge | terrain | 517.6 | -554.9 | 505.5 | 2 | 2 | (unnamed) — footway 360123305 | step 1.33 m |
| 12 | ledge | bridges | -9.3 | -193.6 | 447.3 | 2 | 1 | (unnamed) — service 46785014 | step 1.31 m (deck seam) |
| 13 | ledge | bridges | -782.5 | -572.3 | 460.7 | 2 | 1 | (unnamed) — footway 46532116 | step 0.69 m (deck seam) |
| 14 | wall-on-way | props | 234.2 | -742.5 | 515.3 | 2 | 1 | (unnamed) — footway 919950549 | wall `outline/1265082474/obelisk` crossing the way |
| 15 | wall-on-way | buildings | -272.7 | -722.2 | 480.0 | 2 | 1 | (unnamed) — footway 871158718 | building `building:901` |
| 16 | wall-on-way | trees | 1199.2 | -163 | 488.4 | 2 | 1 | (unnamed) — footway 1223205813 | tree `tree:6175` |
| 17 | water | terrain | -957.6 | 831.9 | 372.2 | 1 | 0 | Quai de la Nautique — footway 32851947 | water |
| 18 | water | terrain | -333.1 | 838.9 | 372.2 | 1 | 0 | (unnamed) — footway 338980343 | water |
| 19 | water | terrain | -203.1 | 793.7 | 372.2 | 1 | 0 | (unnamed) — footway 345037916 | water |
| 20 | water | bridges | 600.9 | 1034.1 | 372.2 | 1 | 0 | (unnamed) — footway 24838233 | water |
| 21 | wall-on-way | bridges | -1196.7 | -550.6 | 453.2 | 1 | 1 | (unnamed) — cycleway 1528719449 | railing `outline/1265082473` |
| 22 | ledge | terrain | -815.5 | -838.8 | 471.8 | 1 | 1 | (unnamed) — footway 700077602 | step 0.93 m |
| 23 | ledge | terrain | -760 | -471.1 | 438.0 | 1 | 1 | (unnamed) — pedestrian 1060440268 | step 1.12 m |
| 24 | ledge | terrain | -755.5 | -469.5 | 441.5 | 1 | 1 | (unnamed) — pedestrian 1060440268 | step 1.22 m |
| 25 | ledge | terrain | -203 | -765.7 | 486.7 | 1 | 1 | (unnamed) — footway 934480369 | step 1.37 m |
| 26 | wall-on-way | bridges | -1168.3 | -564.5 | 445.7 | 1 | 1 | (unnamed) — cycleway 1528719447 | wall `outline/1265082473/pier` crossing the way |
| 27 | ledge | terrain | -1113.9 | -1304.6 | 495.1 | 1 | 1 | (unnamed) — footway 1164427998 | step 0.62 m |
| 28 | wall-on-way | bridges | -854.4 | -856.4 | 471.4 | 1 | 1 | (unnamed) — service 103040963 | railing `metro:m1` crossing the way |
| 29 | ledge | terrain | -774.8 | 100 | 418.1 | 1 | 1 | (unnamed) — footway 45193530 | step 1.61 m |
| 30 | wall-on-way | bridges | -730.8 | -962 | 477.6 | 1 | 1 | (unnamed) — footway 1358631296 | wall `outline/934480362/pier` crossing the way |

## Docks

21/21 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").


## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
