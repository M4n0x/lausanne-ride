# Robot cyclist — where riders get stuck

Generated 2026-12-23T08:20:51.060Z by `node tools/robot.mjs --quick --out reports/robot/w12-walls` in 9.4 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

Excluded ways: 64 of 64 listed (`reports/buildings-fix/exclude-ways.json`). Limits: a route gives up after 6 hops or 240 s; a failed target is tried 2× at most, and the next route teleports out of the failure spot.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 503.0 | 5889 | 93878 s | 264 | 138 | 5995/5999 ways (99.9 %), both directions 48.6 %, 301.8/301.9 km of way; 48 teleports to disconnected ways; 13 escapes after a failed route, 6 retries, 4 targets given up |
| explore | 4.9 | 9 | 759 s | 0 | 0 | 4 rides × 120 s, seed 1, legs {"node":4,"square":3,"cut":2} |
| docks | 9.5 | 21 | 1549 s | 0 | 0 | 21/21 dock→dock rides arrived |

## Counts (65 actionable spots of 176 clusters, 258 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 21 |
| ledge | 37 |
| fall-through | 1 |
| water | 6 |
| unclimbable | 0 |
| stuck | 0 |

| suggested owner | spots |
|---|---:|
| buildings | 7 |
| roads | 0 |
| bridges | 15 |
| props | 3 |
| trees | 0 |
| docks | 0 |
| terrain | 40 |
| physics | 0 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | ledge | terrain | -783.1 | -572.4 | 460.4 | 3 | 3 | (unnamed) — footway 46532116 | step 1.44 m |
| 2 | water | terrain | -813.8 | 667.1 | 371.9 | 2 | 0 | (unnamed) — steps 956063203 | water |
| 3 | wall-on-way | bridges | 79.6 | -705 | 489.4 | 2 | 2 | Ruelle du Flon — footway 298634583 | railing `chain/375289921` crossing the way |
| 4 | wall-on-way | bridges | -273.2 | -721.9 | 480.0 | 2 | 2 | (unnamed) — footway 871158718 | railing `chain/864114865` |
| 5 | ledge | terrain | 221.5 | -730.8 | 498.9 | 2 | 2 | (unnamed) — steps 340412366 | step 0.69 m |
| 6 | ledge | terrain | -1113.7 | -1303.5 | 494.1 | 2 | 2 | (unnamed) — footway 1164427998 | step 1.63 m |
| 7 | wall-on-way | bridges | -1165 | -564.8 | 446.6 | 2 | 2 | (unnamed) — footway 1266301414 | wall `outline/1265082473/pier` crossing the way |
| 8 | wall-on-way | bridges | -854.4 | -856.4 | 471.4 | 2 | 2 | (unnamed) — service 103040963 | railing `metro:m1` crossing the way |
| 9 | wall-on-way | props | 166 | -795.9 | 509.2 | 2 | 2 | (unnamed) — footway 1086374543 | wall `outline/1265082474/obelisk` crossing the way |
| 10 | ledge | terrain | -1208.5 | -646.6 | 465.9 | 2 | 2 | (unnamed) — steps 86033697 | step 0.9 m |
| 11 | wall-on-way | buildings | 430.6 | -607.9 | 509.6 | 2 | 2 | (unnamed) — footway 360123309 | building `building:1012` crossing the way |
| 12 | ledge | terrain | 69.4 | 96.6 | 440.8 | 2 | 1 | (unnamed) — path 53289878 | step 1.11 m |
| 13 | fall-through | bridges | 21.3 | -1015.3 | 514.6 | 1 | 0 | (unnamed) — footway 110450763 | y jump -4.93 m |
| 14 | water | terrain | -566.8 | 951 | 372.1 | 1 | 0 | (unnamed) — footway 68906789 | water |
| 15 | water | terrain | -333.1 | 838.7 | 372.2 | 1 | 0 | (unnamed) — footway 338980343 | water |
| 16 | water | terrain | -203.1 | 793.7 | 372.2 | 1 | 0 | (unnamed) — footway 345037916 | water |
| 17 | water | bridges | 599.1 | 1038.6 | 372.2 | 1 | 0 | (unnamed) — footway 24838233 | water |
| 18 | water | terrain | 1180.1 | 987 | 372.2 | 1 | 0 | Sentier des Rives du Lac — footway 34642910 | water |
| 19 | wall-on-way | bridges | -251.6 | -768.8 | 492.4 | 1 | 1 | (unnamed) — footway 1068999150 | railing `outline/934480363` crossing the way |
| 20 | ledge | bridges | -915.5 | -1213.6 | 499.2 | 1 | 1 | (unnamed) — footway 53636725 | step 0.6 m (deck seam) |
| 21 | ledge | terrain | -760 | -471.1 | 438.0 | 1 | 1 | (unnamed) — pedestrian 1060440268 | step 1.14 m |
| 22 | wall-on-way | bridges | -1193.8 | -564.3 | 444.7 | 1 | 1 | (unnamed) — footway 1087530964 | wall `outline/1265082473/pier` crossing the way |
| 23 | wall-on-way | bridges | -1069.9 | -1268.9 | 493.1 | 1 | 1 | (unnamed) — footway 1358627124 | wall `chain/1164427999/abutment` crossing the way |
| 24 | wall-on-way | props | -846 | -859.9 | 471.2 | 1 | 1 | (unnamed) — footway 584711583 | wall `metro:m1` crossing the way |
| 25 | wall-on-way | bridges | -730.8 | -962 | 477.6 | 1 | 1 | (unnamed) — footway 1358631296 | wall `outline/934480362/pier` crossing the way |
| 26 | wall-on-way | buildings | -644.4 | -958.6 | 488.3 | 1 | 1 | (unnamed) — footway 46895346 | building `building:686` crossing the way |
| 27 | wall-on-way | buildings | -279.2 | -687 | 495.7 | 1 | 1 | Passerelle Lucy-Dutoit — footway 44647283 | building `building:973` crossing the way |
| 28 | wall-on-way | bridges | -179.4 | -683.2 | 481.1 | 1 | 1 | (unnamed) — footway 1307019505 | wall `outline/934480363/pier` crossing the way |
| 29 | wall-on-way | buildings | 79.5 | -842.3 | 513.7 | 1 | 1 | (unnamed) — footway 916821899 | building `building:767` |
| 30 | wall-on-way | buildings | 264.4 | -261.4 | 467.6 | 1 | 1 | (unnamed) — footway 1330250780 | building `building:1424` |

## Docks

21/21 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").


## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
