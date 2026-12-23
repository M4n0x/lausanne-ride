# Robot cyclist — where riders get stuck

Generated 2026-12-23T08:51:10.426Z by `node tools/robot.mjs --quick --out reports/fix-w12/buildings/robot` in 9.0 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

Excluded ways: 30 of 64 listed (`reports/buildings-fix/exclude-ways.json`); not in roads.json: 956209884, 956209885, 956209888, 956209890, 956209887, 956209889, 744363587, 744363588, 744363592, 744363593, 744363595, 744363600, 744363601, 744363602, 744363608, 744363609, 744363611, 956197553, 956197554, 956197568, 956209880, 956209881, 744363591, 744363599, 744363605, 744363610, 956197550, 956197559, 956197565, 956197566, 956197567, 956197569, 956209882, 956209883. Limits: a route gives up after 6 hops or 240 s; a failed target is tried 2× at most, and the next route teleports out of the failure spot.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 501.5 | 5886 | 93772 s | 297 | 151 | 5992/5996 ways (99.9 %), both directions 48.3 %, 301.8/301.8 km of way; 47 teleports to disconnected ways; 16 escapes after a failed route, 8 retries, 5 targets given up |
| explore | 5.7 | 10 | 899 s | 0 | 0 | 4 rides × 120 s, seed 1, legs {"node":4,"square":5,"cut":1} |
| docks | 9.5 | 21 | 1548 s | 0 | 0 | 21/21 dock→dock rides arrived |

## Counts (72 actionable spots of 181 clusters, 276 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 22 |
| ledge | 43 |
| fall-through | 1 |
| water | 6 |
| unclimbable | 0 |
| stuck | 0 |

| suggested owner | spots |
|---|---:|
| buildings | 9 |
| roads | 0 |
| bridges | 12 |
| props | 3 |
| trees | 2 |
| docks | 0 |
| terrain | 46 |
| physics | 0 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | ledge | terrain | -783.1 | -572.4 | 460.4 | 3 | 3 | (unnamed) — footway 46532116 | step 1.44 m |
| 2 | ledge | terrain | 122 | -1263.9 | 516.6 | 3 | 2 | Place du Tunnel — secondary 27336568 | step 0.64 m |
| 3 | ledge | terrain | 221.7 | -730.5 | 499.7 | 3 | 2 | (unnamed) — footway 352463580 | step 0.69 m |
| 4 | water | terrain | -813.8 | 667.1 | 371.9 | 2 | 0 | (unnamed) — steps 956063203 | water |
| 5 | ledge | terrain | 507 | -561.4 | 507.3 | 2 | 4 | (unnamed) — footway 360123305 | step 0.6 m |
| 6 | wall-on-way | bridges | 79.6 | -705 | 489.4 | 2 | 2 | Ruelle du Flon — footway 298634583 | railing `chain/375289921` crossing the way |
| 7 | wall-on-way | bridges | -1168.7 | -563.4 | 445.5 | 2 | 2 | (unnamed) — footway 1266301414 | wall `outline/1265082473/pier` crossing the way |
| 8 | ledge | terrain | -1113.7 | -1303.5 | 494.1 | 2 | 2 | (unnamed) — footway 1164427998 | step 1.61 m |
| 9 | wall-on-way | bridges | -854.4 | -856.4 | 471.4 | 2 | 2 | (unnamed) — service 103040963 | railing `metro:m1` crossing the way |
| 10 | wall-on-way | props | 165.9 | -795.9 | 509.2 | 2 | 2 | (unnamed) — footway 1086374543 | wall `outline/1265082474/obelisk` crossing the way |
| 11 | ledge | terrain | 523.5 | -563.3 | 506.7 | 2 | 2 | (unnamed) — footway 360123305 | step 0.63 m |
| 12 | ledge | terrain | -1208.5 | -646.6 | 465.9 | 2 | 2 | (unnamed) — steps 86033697 | step 0.9 m |
| 13 | ledge | terrain | -622.9 | -575.2 | 466.8 | 2 | 2 | (unnamed) — footway 45779956 | step 0.61 m |
| 14 | ledge | terrain | 486.4 | -574 | 506.6 | 2 | 2 | (unnamed) — footway 360123305 | step 0.6 m |
| 15 | ledge | terrain | 492.6 | -570.2 | 507.0 | 2 | 2 | (unnamed) — footway 360123305 | step 0.64 m |
| 16 | ledge | terrain | 499.5 | -566 | 506.4 | 2 | 2 | (unnamed) — footway 360123305 | step 0.64 m |
| 17 | ledge | terrain | 517.6 | -554.9 | 505.6 | 2 | 2 | (unnamed) — footway 360123305 | step 1.31 m |
| 18 | wall-on-way | buildings | -272.7 | -722.1 | 480.0 | 2 | 1 | (unnamed) — footway 871158718 | building `building:901` |
| 19 | ledge | terrain | 69.4 | 96.6 | 440.8 | 2 | 1 | (unnamed) — path 53289878 | step 1.11 m |
| 20 | fall-through | bridges | 21.3 | -1015.3 | 514.6 | 1 | 0 | (unnamed) — footway 110450763 | y jump -4.9 m |
| 21 | water | terrain | -566.8 | 951 | 372.1 | 1 | 0 | (unnamed) — footway 68906789 | water |
| 22 | water | terrain | -333.1 | 838.7 | 372.2 | 1 | 0 | (unnamed) — footway 338980343 | water |
| 23 | water | terrain | -203.1 | 793.7 | 372.2 | 1 | 0 | (unnamed) — footway 345037916 | water |
| 24 | water | bridges | 599.1 | 1038.7 | 372.2 | 1 | 0 | (unnamed) — footway 24838233 | water |
| 25 | water | terrain | 1180.1 | 987 | 372.2 | 1 | 0 | Sentier des Rives du Lac — footway 34642910 | water |
| 26 | wall-on-way | bridges | -252.4 | -770.1 | 492.4 | 1 | 1 | (unnamed) — footway 1068999150 | railing `outline/934480363` crossing the way |
| 27 | ledge | bridges | -915.5 | -1213.6 | 499.2 | 1 | 1 | (unnamed) — footway 53636725 | step 0.6 m (deck seam) |
| 28 | wall-on-way | props | -846 | -859.9 | 471.2 | 1 | 1 | (unnamed) — footway 584711583 | wall `metro:m1` crossing the way |
| 29 | ledge | terrain | -774.8 | 100 | 418.3 | 1 | 1 | (unnamed) — footway 45193530 | step 1.81 m |
| 30 | wall-on-way | bridges | -730.8 | -962 | 477.6 | 1 | 1 | (unnamed) — footway 1358631296 | wall `outline/934480362/pier` crossing the way |

## Docks

21/21 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").


## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
