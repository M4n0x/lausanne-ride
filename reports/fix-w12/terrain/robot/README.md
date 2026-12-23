# Robot cyclist — where riders get stuck

Generated 2026-12-23T08:12:38.494Z by `node tools/robot.mjs --quick --out reports/fix-w12/terrain/robot` in 15.2 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

Excluded ways: 64 of 64 listed (`reports/buildings-fix/exclude-ways.json`). Limits: a route gives up after 6 hops or 240 s; a failed target is tried 2× at most, and the next route teleports out of the failure spot.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 500.7 | 5888 | 93806 s | 298 | 152 | 5995/5999 ways (99.9 %), both directions 48.5 %, 301.8/301.9 km of way; 49 teleports to disconnected ways; 14 escapes after a failed route, 5 retries, 4 targets given up |
| explore | 4.9 | 9 | 759 s | 0 | 0 | 4 rides × 120 s, seed 1, legs {"node":4,"square":3,"cut":2} |
| docks | 9.8 | 21 | 1642 s | 6 | 3 | 21/21 dock→dock rides arrived |

## Counts (73 actionable spots of 195 clusters, 300 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 20 |
| ledge | 46 |
| fall-through | 0 |
| water | 6 |
| unclimbable | 1 |
| stuck | 0 |

| suggested owner | spots |
|---|---:|
| buildings | 7 |
| roads | 0 |
| bridges | 13 |
| props | 2 |
| trees | 1 |
| docks | 0 |
| terrain | 50 |
| physics | 0 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | wall-on-way | bridges | -174.8 | -675.5 | 492.3 | 3 | 3 | (unnamed) — footway 1307019505 | railing `outline/934480363` crossing the way |
| 2 | ledge | terrain | -1207.4 | -645.6 | 465.7 | 3 | 3 | (unnamed) — steps 86033697 | step 0.9 m |
| 3 | water | terrain | -813.8 | 667.1 | 371.9 | 2 | 0 | (unnamed) — steps 956063203 | water |
| 4 | ledge | terrain | -782.8 | -572.2 | 460.5 | 2 | 2 | (unnamed) — footway 46532116 | step 1.44 m |
| 5 | wall-on-way | bridges | 79.6 | -705 | 489.5 | 2 | 2 | Ruelle du Flon — footway 298634583 | railing `chain/375289921` crossing the way |
| 6 | ledge | terrain | 141.1 | -1363.9 | 538.7 | 2 | 2 | Chemin du Petit-Château — service 47008038 | step 0.89 m |
| 7 | wall-on-way | bridges | -1165 | -564.8 | 446.6 | 2 | 2 | (unnamed) — footway 1266301414 | wall `outline/1265082473/pier` crossing the way |
| 8 | ledge | terrain | -1113.7 | -1303.6 | 494.3 | 2 | 2 | (unnamed) — footway 1164427998 | step 0.97 m |
| 9 | wall-on-way | bridges | -854.4 | -856.4 | 471.4 | 2 | 2 | (unnamed) — service 103040963 | railing `metro:m1` crossing the way |
| 10 | wall-on-way | props | 166 | -795.9 | 509.2 | 2 | 2 | (unnamed) — footway 1086374543 | wall `outline/1265082474/obelisk` crossing the way |
| 11 | wall-on-way | bridges | -272.7 | -722.1 | 480.0 | 2 | 2 | (unnamed) — footway 871158718 | railing `chain/864114865` |
| 12 | ledge | terrain | 220.8 | -731.5 | 499.2 | 2 | 2 | (unnamed) — steps 340412366 | step 0.69 m |
| 13 | ledge | terrain | 234.2 | -526.3 | 501.2 | 2 | 2 | (unnamed) — footway 1148049227 | step 1.12 m |
| 14 | wall-on-way | buildings | 430.6 | -607.9 | 509.6 | 2 | 2 | (unnamed) — footway 360123309 | building `building:1012` crossing the way |
| 15 | ledge | terrain | 69.4 | 96.6 | 440.8 | 2 | 1 | (unnamed) — path 53289878 | step 1.11 m |
| 16 | ledge | bridges | -240.6 | 581.3 | 396.5 | 2 | 0 | (unnamed) — steps 344984084 | step 1.29 m (deck seam) |
| 17 | water | terrain | -566.8 | 951 | 372.1 | 1 | 0 | (unnamed) — footway 68906789 | water |
| 18 | water | terrain | -333.1 | 838.7 | 372.2 | 1 | 0 | (unnamed) — footway 338980343 | water |
| 19 | water | terrain | -203.1 | 793.7 | 372.2 | 1 | 0 | (unnamed) — footway 345037916 | water |
| 20 | water | bridges | 599.1 | 1038.6 | 372.2 | 1 | 0 | (unnamed) — footway 24838233 | water |
| 21 | water | terrain | 1180.1 | 987 | 372.2 | 1 | 0 | Sentier des Rives du Lac — footway 34642910 | water |
| 22 | ledge | terrain | -889.7 | -873.2 | 460.3 | 1 | 1 | (unnamed) — service 44465285 | step 1.17 m |
| 23 | ledge | terrain | 431 | -1296.7 | 542.6 | 1 | 1 | Chemin du Calvaire — footway 126788525 | step 1 m |
| 24 | ledge | terrain | -646.5 | -585.5 | 474.5 | 1 | 1 | (unnamed) — footway 45779956 | step 1.42 m |
| 25 | ledge | terrain | -956.2 | -516.7 | 448.6 | 1 | 1 | (unnamed) — cycleway 921499181 | step 1.38 m |
| 26 | ledge | bridges | -915.5 | -1213.6 | 499.2 | 1 | 1 | (unnamed) — footway 53636725 | step 0.6 m (deck seam) |
| 27 | ledge | terrain | -760 | -471 | 438.0 | 1 | 1 | (unnamed) — pedestrian 1060440268 | step 1.14 m |
| 28 | ledge | terrain | 207.2 | -524.2 | 496.8 | 1 | 1 | (unnamed) — footway 1148049227 | step 0.65 m |
| 29 | wall-on-way | bridges | -1193.8 | -564.3 | 444.7 | 1 | 1 | (unnamed) — footway 1087530964 | wall `outline/1265082473/pier` crossing the way |
| 30 | wall-on-way | props | -846 | -859.9 | 471.2 | 1 | 1 | (unnamed) — footway 584711583 | wall `metro:m1` crossing the way |

## Docks

21/21 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").


## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
