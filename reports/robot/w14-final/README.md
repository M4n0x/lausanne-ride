# Robot cyclist — where riders get stuck

Generated 2026-12-23T12:27:07.646Z by `node tools/robot.mjs --quick --out reports/robot/w14-final` in 10.6 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

Excluded ways: 35 of 69 listed (`reports/buildings-fix/exclude-ways.json`); not in roads.json: 956209884, 956209885, 956209888, 956209890, 956209887, 956209889, 744363587, 744363588, 744363592, 744363593, 744363595, 744363600, 744363601, 744363602, 744363608, 744363609, 744363611, 956197553, 956197554, 956197568, 956209880, 956209881, 744363591, 744363599, 744363605, 744363610, 956197550, 956197559, 956197565, 956197566, 956197567, 956197569, 956209882, 956209883. Limits: a route gives up after 6 hops or 240 s; a failed target is tried 2× at most, and the next route teleports out of the failure spot.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 503.4 | 5889 | 93826 s | 279 | 145 | 5991/5994 ways (99.9 %), both directions 48.0 %, 301.8/301.8 km of way; 49 teleports to disconnected ways; 15 escapes after a failed route, 6 retries, 4 targets given up |
| explore | 5.4 | 10 | 858 s | 0 | 0 | 4 rides × 120 s, seed 1, legs {"node":4,"square":5,"cut":1} |
| docks | 8.0 | 21 | 1382 s | 2 | 1 | 21/21 dock→dock rides arrived |

## Counts (69 actionable spots of 162 clusters, 255 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 19 |
| ledge | 44 |
| fall-through | 0 |
| water | 6 |
| unclimbable | 0 |
| stuck | 0 |

| suggested owner | spots |
|---|---:|
| buildings | 3 |
| roads | 0 |
| bridges | 12 |
| props | 6 |
| trees | 2 |
| docks | 1 |
| terrain | 45 |
| physics | 0 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | ledge | bridges | -254.1 | -767.7 | 484.7 | 3 | 3 | (unnamed) — footway 1068999150 | step 1.4 m (deck seam) |
| 2 | wall-on-way | bridges | -854.4 | -856.5 | 471.0 | 3 | 3 | (unnamed) — service 103040963 | railing `metro:m1` crossing the way |
| 3 | ledge | terrain | -1203.3 | -643.5 | 465.3 | 3 | 3 | (unnamed) — steps 86033697 | step 0.94 m |
| 4 | wall-on-way | bridges | 78.8 | -707.4 | 488.0 | 3 | 3 | Ruelle du Flon — footway 298634583 | railing `chain/375289921` |
| 5 | water | terrain | -813.8 | 667.1 | 371.9 | 2 | 0 | (unnamed) — steps 956063203 | water |
| 6 | ledge | terrain | 507 | -561.4 | 507.3 | 2 | 4 | (unnamed) — footway 360123305 | step 0.61 m |
| 7 | ledge | terrain | -648.1 | -584.6 | 466.3 | 2 | 2 | (unnamed) — footway 1394931027 | step 0.84 m |
| 8 | wall-on-way | props | 164.7 | -797.3 | 514.8 | 2 | 2 | (unnamed) — footway 1086374543 | wall `outline/1265082474/obelisk` crossing the way |
| 9 | ledge | terrain | 523.5 | -563.3 | 506.9 | 2 | 2 | (unnamed) — footway 360123305 | step 0.65 m |
| 10 | ledge | terrain | -1231.6 | -387.6 | 426.7 | 2 | 2 | (unnamed) — service 1361644919 | step 0.92 m |
| 11 | wall-on-way | props | 123.2 | -1259.3 | 515.9 | 2 | 2 | (unnamed) — footway 127678457 | wall `wall` |
| 12 | ledge | terrain | 486.4 | -574 | 506.5 | 2 | 2 | (unnamed) — footway 360123305 | step 0.61 m |
| 13 | ledge | terrain | 492.6 | -570.2 | 506.9 | 2 | 2 | (unnamed) — footway 360123305 | step 0.64 m |
| 14 | ledge | terrain | 499.5 | -566 | 506.4 | 2 | 2 | (unnamed) — footway 360123305 | step 0.65 m |
| 15 | ledge | terrain | 517.6 | -554.9 | 505.5 | 2 | 2 | (unnamed) — footway 360123305 | step 1.33 m |
| 16 | ledge | bridges | -9.3 | -193.6 | 447.3 | 2 | 1 | (unnamed) — service 46785014 | step 1.32 m (deck seam) |
| 17 | wall-on-way | buildings | -272.7 | -722.2 | 480.0 | 2 | 1 | (unnamed) — footway 871158718 | building `building:901` |
| 18 | ledge | terrain | -1116.5 | -1303.6 | 489.8 | 2 | 1 | (unnamed) — footway 1358627124 | step 0.7 m |
| 19 | ledge | terrain | 234.9 | -524.8 | 501.0 | 2 | 1 | (unnamed) — footway 1148049227 | step 1.49 m |
| 20 | water | terrain | -957.6 | 831.9 | 372.2 | 1 | 0 | Quai de la Nautique — footway 32851947 | water |
| 21 | water | terrain | -566.8 | 950.9 | 372.2 | 1 | 0 | (unnamed) — footway 68906789 | water |
| 22 | water | terrain | -333.1 | 838.8 | 372.2 | 1 | 0 | (unnamed) — footway 338980343 | water |
| 23 | water | terrain | -203.1 | 793.7 | 372.2 | 1 | 0 | (unnamed) — footway 345037916 | water |
| 24 | water | bridges | 600.9 | 1034.1 | 372.2 | 1 | 0 | (unnamed) — footway 24838233 | water |
| 25 | ledge | terrain | -1211.7 | -650.1 | 465.9 | 1 | 1 | (unnamed) — footway 921511856 | step 0.62 m |
| 26 | ledge | terrain | 43.8 | -850 | 511.1 | 1 | 1 | (unnamed) — footway 916821925 | step 1.33 m |
| 27 | ledge | terrain | -1108 | -1300.3 | 494.6 | 1 | 1 | (unnamed) — footway 1164427998 | step 0.63 m |
| 28 | ledge | terrain | -815.5 | -838.8 | 471.5 | 1 | 1 | (unnamed) — footway 700077602 | step 0.93 m |
| 29 | ledge | terrain | -782.4 | -572.3 | 460.6 | 1 | 1 | (unnamed) — path 46532121 | step 0.76 m |
| 30 | ledge | terrain | -760 | -471.1 | 437.9 | 1 | 1 | (unnamed) — pedestrian 1060440268 | step 1.12 m |

## Docks

21/21 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").


## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
