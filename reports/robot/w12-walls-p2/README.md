# Robot cyclist — where riders get stuck

Generated 2026-12-23T08:41:25.374Z by `node tools/robot.mjs --quick --out reports/robot/w12-walls-p2` in 9.4 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

Excluded ways: 30 of 64 listed (`reports/buildings-fix/exclude-ways.json`); not in roads.json: 956209884, 956209885, 956209888, 956209890, 956209887, 956209889, 744363587, 744363588, 744363592, 744363593, 744363595, 744363600, 744363601, 744363602, 744363608, 744363609, 744363611, 956197553, 956197554, 956197568, 956209880, 956209881, 744363591, 744363599, 744363605, 744363610, 956197550, 956197559, 956197565, 956197566, 956197567, 956197569, 956209882, 956209883. Limits: a route gives up after 6 hops or 240 s; a failed target is tried 2× at most, and the next route teleports out of the failure spot.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 501.0 | 5888 | 94235 s | 349 | 172 | 5992/5996 ways (99.9 %), both directions 48.7 %, 301.8/301.8 km of way; 46 teleports to disconnected ways; 17 escapes after a failed route, 7 retries, 5 targets given up |
| explore | 5.7 | 10 | 898 s | 0 | 0 | 4 rides × 120 s, seed 1, legs {"node":4,"square":5,"cut":1} |
| docks | 9.5 | 21 | 1548 s | 0 | 0 | 21/21 dock→dock rides arrived |

## Counts (86 actionable spots of 230 clusters, 337 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 26 |
| ledge | 54 |
| fall-through | 0 |
| water | 6 |
| unclimbable | 0 |
| stuck | 0 |

| suggested owner | spots |
|---|---:|
| buildings | 10 |
| roads | 0 |
| bridges | 12 |
| props | 5 |
| trees | 2 |
| docks | 0 |
| terrain | 57 |
| physics | 0 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | ledge | terrain | -1208.1 | -646.2 | 465.7 | 3 | 3 | (unnamed) — steps 86033697 | step 0.9 m |
| 2 | wall-on-way | bridges | 78.8 | -707.4 | 488.0 | 3 | 3 | Ruelle du Flon — footway 298634583 | railing `chain/375289921` |
| 3 | ledge | terrain | 122 | -1263.9 | 516.6 | 3 | 2 | Place du Tunnel — secondary 27336568 | step 0.64 m |
| 4 | water | terrain | -813.8 | 667.1 | 371.9 | 2 | 0 | (unnamed) — steps 956063203 | water |
| 5 | ledge | terrain | 507 | -561.4 | 507.3 | 2 | 4 | (unnamed) — footway 360123305 | step 0.6 m |
| 6 | ledge | terrain | -782.8 | -572.2 | 460.5 | 2 | 2 | (unnamed) — footway 46532116 | step 1.44 m |
| 7 | ledge | terrain | 123.8 | -1393.5 | 544.1 | 2 | 2 | Chemin du Petit-Château — service 47008038 | step 0.65 m |
| 8 | wall-on-way | bridges | -1168.7 | -563.4 | 445.5 | 2 | 2 | (unnamed) — footway 1266301414 | wall `outline/1265082473/pier` crossing the way |
| 9 | ledge | terrain | -1113.7 | -1303.6 | 494.3 | 2 | 2 | (unnamed) — footway 1164427998 | step 0.96 m |
| 10 | wall-on-way | bridges | -854.4 | -856.4 | 471.4 | 2 | 2 | (unnamed) — service 103040963 | railing `metro:m1` crossing the way |
| 11 | wall-on-way | props | 165.9 | -795.9 | 509.1 | 2 | 2 | (unnamed) — footway 1086374543 | wall `outline/1265082474/obelisk` crossing the way |
| 12 | ledge | terrain | 523.5 | -563.3 | 506.6 | 2 | 2 | (unnamed) — footway 360123305 | step 0.63 m |
| 13 | ledge | terrain | -645.7 | -583.1 | 473.0 | 2 | 2 | (unnamed) — footway 45779956 | step 2.29 m |
| 14 | ledge | terrain | 220.8 | -731.5 | 499.2 | 2 | 2 | (unnamed) — steps 340412366 | step 0.69 m |
| 15 | ledge | terrain | 486.4 | -574 | 506.6 | 2 | 2 | (unnamed) — footway 360123305 | step 0.6 m |
| 16 | ledge | terrain | 492.6 | -570.2 | 507.0 | 2 | 2 | (unnamed) — footway 360123305 | step 0.64 m |
| 17 | ledge | terrain | 499.5 | -566 | 506.4 | 2 | 2 | (unnamed) — footway 360123305 | step 0.64 m |
| 18 | ledge | terrain | 517.6 | -554.9 | 505.6 | 2 | 2 | (unnamed) — footway 360123305 | step 1.31 m |
| 19 | wall-on-way | buildings | -272.7 | -722.1 | 480.0 | 2 | 1 | (unnamed) — footway 871158718 | building `building:901` |
| 20 | ledge | terrain | 69.4 | 96.6 | 440.8 | 2 | 1 | (unnamed) — path 53289878 | step 1.11 m |
| 21 | ledge | bridges | -240.7 | 581.3 | 396.5 | 2 | 0 | (unnamed) — steps 344984084 | step 1.27 m (deck seam) |
| 22 | ledge | terrain | 142.5 | -1362.7 | 538.5 | 2 | 0 | Chemin du Petit-Château — service 47008038 | step 0.89 m |
| 23 | water | terrain | -566.8 | 951 | 372.1 | 1 | 0 | (unnamed) — footway 68906789 | water |
| 24 | water | terrain | -333.1 | 838.7 | 372.2 | 1 | 0 | (unnamed) — footway 338980343 | water |
| 25 | water | terrain | -203.1 | 793.7 | 372.2 | 1 | 0 | (unnamed) — footway 345037916 | water |
| 26 | water | bridges | 599.1 | 1038.6 | 372.2 | 1 | 0 | (unnamed) — footway 24838233 | water |
| 27 | water | terrain | 1180.1 | 987 | 372.2 | 1 | 0 | Sentier des Rives du Lac — footway 34642910 | water |
| 28 | wall-on-way | bridges | -251.6 | -768.9 | 492.4 | 1 | 1 | (unnamed) — footway 1068999150 | railing `outline/934480363` crossing the way |
| 29 | ledge | terrain | -954.4 | -516.2 | 449.1 | 1 | 1 | (unnamed) — cycleway 921499181 | step 1.21 m |
| 30 | ledge | bridges | -915.5 | -1213.6 | 499.2 | 1 | 1 | (unnamed) — footway 53636725 | step 0.6 m (deck seam) |

## Docks

21/21 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").


## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
