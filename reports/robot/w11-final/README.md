# Robot cyclist — where riders get stuck

Generated 2026-12-23T07:45:23.607Z by `node tools/robot.mjs --quick --out reports/robot/w11-final` in 9.1 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

Excluded ways: 44 of 44 listed (`reports/buildings-fix/exclude-ways.json`). Limits: a route gives up after 6 hops or 240 s; a failed target is tried 2× at most, and the next route teleports out of the failure spot.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 502.3 | 5913 | 94276 s | 308 | 146 | 6011/6019 ways (99.9 %), both directions 48.0 %, 302.6/302.7 km of way; 50 teleports to disconnected ways; 26 escapes after a failed route, 10 retries, 8 targets given up |
| explore | 5.2 | 11 | 824 s | 0 | 0 | 4 rides × 120 s, seed 1, legs {"node":5,"square":4,"cut":2} |
| docks | 9.5 | 21 | 1549 s | 0 | 0 | 21/21 dock→dock rides arrived |

## Counts (86 actionable spots of 203 clusters, 343 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 40 |
| ledge | 38 |
| fall-through | 1 |
| water | 6 |
| unclimbable | 0 |
| stuck | 1 |

| suggested owner | spots |
|---|---:|
| buildings | 25 |
| roads | 0 |
| bridges | 15 |
| props | 2 |
| trees | 3 |
| docks | 0 |
| terrain | 40 |
| physics | 1 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | wall-on-way | bridges | -1164.3 | -565.5 | 447.0 | 3 | 3 | (unnamed) — footway 1266301414 | wall `outline/1265082473/pier` crossing the way |
| 2 | ledge | terrain | -1208.1 | -646.2 | 465.7 | 3 | 3 | (unnamed) — steps 86033697 | step 0.9 m |
| 3 | water | terrain | -813.8 | 667.1 | 371.9 | 2 | 0 | (unnamed) — steps 956063203 | water |
| 4 | ledge | terrain | -782.8 | -572.2 | 460.5 | 2 | 2 | (unnamed) — footway 46532116 | step 1.44 m |
| 5 | ledge | terrain | 140.9 | -1364 | 538.5 | 2 | 2 | Chemin du Petit-Château — service 47008038 | step 0.89 m |
| 6 | ledge | terrain | -760.4 | -471.1 | 438.1 | 2 | 2 | (unnamed) — pedestrian 1060440268 | step 1.14 m |
| 7 | wall-on-way | buildings | 565.3 | -29.8 | 472.5 | 2 | 2 | (unnamed) — service 48358974 | building `building:1754` crossing the way |
| 8 | wall-on-way | buildings | 1071.9 | -152.3 | 484.1 | 2 | 2 | (unnamed) — service 48246286 | building `building:1618` crossing the way |
| 9 | ledge | terrain | -1113.7 | -1303.6 | 494.3 | 2 | 2 | (unnamed) — footway 1164427998 | step 0.96 m |
| 10 | wall-on-way | bridges | -854.4 | -856.4 | 471.4 | 2 | 2 | (unnamed) — service 103040963 | railing `metro:m1` crossing the way |
| 11 | wall-on-way | buildings | -516.4 | 94.9 | 414.1 | 2 | 2 | (unnamed) — service 1566675277 | building `building:1895` crossing the way |
| 12 | wall-on-way | props | 165.9 | -795.9 | 509.1 | 2 | 2 | (unnamed) — footway 1086374543 | wall `outline/1265082474/obelisk` crossing the way |
| 13 | wall-on-way | buildings | -279.7 | -685.5 | 495.8 | 2 | 2 | Passerelle du Grand-Pont — footway 23406978 | building `building:973` crossing the way |
| 14 | wall-on-way | bridges | -272.7 | -722.1 | 480.0 | 2 | 2 | (unnamed) — footway 871158718 | railing `chain/864114865` |
| 15 | wall-on-way | buildings | 67.4 | -740.2 | 484.9 | 2 | 2 | (unnamed) — footway 375289926 | building `building:893` |
| 16 | wall-on-way | bridges | 80.4 | -710.1 | 487.5 | 2 | 2 | Ruelle du Flon — footway 298634583 | railing `chain/375289921` |
| 17 | ledge | terrain | 220.8 | -731.5 | 499.2 | 2 | 2 | (unnamed) — steps 340412366 | step 0.69 m |
| 18 | ledge | terrain | 225.6 | -727.2 | 501.4 | 2 | 1 | (unnamed) — footway 1086374544 | step 4.3 m |
| 19 | ledge | terrain | 69.4 | 96.6 | 440.8 | 2 | 1 | (unnamed) — path 53289878 | step 1.11 m |
| 20 | ledge | bridges | -240.7 | 581.3 | 396.4 | 2 | 0 | (unnamed) — steps 344984084 | step 1.28 m (deck seam) |
| 21 | stuck | physics | -196.3 | -1050.7 | 510.8 | 2 | 2 | (unnamed) — footway 375442722 | circling |
| 22 | fall-through | buildings | 345.1 | -331 | 482.1 | 1 | 0 | (unnamed) — footway 48473261 | inside building `building:1361` |
| 23 | water | terrain | -566.8 | 951 | 372.1 | 1 | 0 | (unnamed) — footway 68906789 | water |
| 24 | water | terrain | -333.1 | 838.7 | 372.2 | 1 | 0 | (unnamed) — footway 338980343 | water |
| 25 | water | terrain | -203.1 | 793.7 | 372.2 | 1 | 0 | (unnamed) — footway 345037916 | water |
| 26 | water | bridges | 599.1 | 1038.7 | 372.2 | 1 | 0 | (unnamed) — footway 24838233 | water |
| 27 | water | terrain | 1180.1 | 987 | 372.2 | 1 | 0 | Sentier des Rives du Lac — footway 34642910 | water |
| 28 | wall-on-way | bridges | 80.1 | -704.8 | 489.7 | 1 | 1 | Ruelle du Flon — footway 298634583 | railing `chain/375289921` |
| 29 | ledge | bridges | -252.8 | -767.4 | 484.3 | 1 | 1 | Passerelle Lucy-Dutoit — footway 44647283 | step 0.64 m (deck seam) |
| 30 | ledge | terrain | -956.2 | -516.7 | 448.8 | 1 | 1 | (unnamed) — cycleway 921499181 | step 1.33 m |

## Docks

21/21 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").


## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
