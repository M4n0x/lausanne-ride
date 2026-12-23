# Robot cyclist — where riders get stuck

Generated 2026-12-23T09:41:13.321Z by `node tools/robot.mjs --quick --out reports/fix-w13/tunnels/robot` in 124.2 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

Excluded ways: 30 of 64 listed (`reports/buildings-fix/exclude-ways.json`); not in roads.json: 956209884, 956209885, 956209888, 956209890, 956209887, 956209889, 744363587, 744363588, 744363592, 744363593, 744363595, 744363600, 744363601, 744363602, 744363608, 744363609, 744363611, 956197553, 956197554, 956197568, 956209880, 956209881, 744363591, 744363599, 744363605, 744363610, 956197550, 956197559, 956197565, 956197566, 956197567, 956197569, 956209882, 956209883. Limits: a route gives up after 6 hops or 240 s; a failed target is tried 2× at most, and the next route teleports out of the failure spot.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 504.1 | 5890 | 94191 s | 299 | 153 | 5995/5999 ways (99.9 %), both directions 48.6 %, 301.9/302.0 km of way; 47 teleports to disconnected ways; 15 escapes after a failed route, 7 retries, 6 targets given up |
| explore | 4.9 | 9 | 810 s | 2 | 1 | 4 rides × 120 s, seed 1, legs {"node":3,"square":4,"cut":2} |
| docks | 8.0 | 21 | 1354 s | 0 | 0 | 21/21 dock→dock rides arrived |

## Counts (75 actionable spots of 177 clusters, 271 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 20 |
| ledge | 48 |
| fall-through | 1 |
| water | 6 |
| unclimbable | 0 |
| stuck | 0 |

| suggested owner | spots |
|---|---:|
| buildings | 5 |
| roads | 0 |
| bridges | 14 |
| props | 4 |
| trees | 2 |
| docks | 0 |
| terrain | 50 |
| physics | 0 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | ledge | terrain | -1208.2 | -646.3 | 465.5 | 3 | 3 | (unnamed) — steps 86033697 | step 0.9 m |
| 2 | water | terrain | -813.8 | 667.1 | 371.9 | 2 | 0 | (unnamed) — steps 956063203 | water |
| 3 | ledge | terrain | 507 | -561.4 | 507.3 | 2 | 4 | (unnamed) — footway 360123305 | step 0.6 m |
| 4 | ledge | terrain | -782.8 | -572.2 | 460.5 | 2 | 2 | (unnamed) — footway 46532116 | step 1.44 m |
| 5 | wall-on-way | bridges | 79.6 | -705 | 489.4 | 2 | 2 | Ruelle du Flon — footway 298634583 | railing `chain/375289921` crossing the way |
| 6 | ledge | terrain | 221.5 | -730.8 | 498.9 | 2 | 2 | (unnamed) — steps 340412366 | step 0.69 m |
| 7 | wall-on-way | bridges | -854.4 | -856.4 | 471.4 | 2 | 2 | (unnamed) — service 103040963 | railing `metro:m1` crossing the way |
| 8 | wall-on-way | props | 165.9 | -795.9 | 509.2 | 2 | 2 | (unnamed) — footway 1086374543 | wall `outline/1265082474/obelisk` crossing the way |
| 9 | ledge | terrain | 523.5 | -563.3 | 506.7 | 2 | 2 | (unnamed) — footway 360123305 | step 0.63 m |
| 10 | wall-on-way | bridges | -272.7 | -722.1 | 480.0 | 2 | 2 | (unnamed) — footway 871158718 | railing `chain/864114865` |
| 11 | wall-on-way | bridges | 412 | 121.8 | 443.0 | 2 | 2 | Chemin de Montolivet — residential 1243248405 | wall `chain/1266059880/abutment` |
| 12 | ledge | terrain | -1111.2 | -1299.6 | 491.6 | 2 | 2 | (unnamed) — footway 1164427998 | step 0.91 m |
| 13 | ledge | terrain | -630.8 | -577.8 | 466.6 | 2 | 2 | (unnamed) — footway 45779956 | step 0.82 m |
| 14 | ledge | terrain | -624.9 | -575.9 | 466.9 | 2 | 2 | (unnamed) — footway 45779956 | step 0.68 m |
| 15 | ledge | terrain | -606.9 | -570 | 468.7 | 2 | 2 | (unnamed) — footway 45779956 | step 1.08 m |
| 16 | ledge | terrain | -600.8 | -568.1 | 469.4 | 2 | 2 | (unnamed) — footway 45779956 | step 1.74 m |
| 17 | ledge | terrain | -586.7 | -563.5 | 470.4 | 2 | 2 | (unnamed) — footway 45779956 | step 1.61 m |
| 18 | ledge | terrain | -580.9 | -561.6 | 471.1 | 2 | 2 | (unnamed) — footway 45779956 | step 0.63 m |
| 19 | ledge | terrain | -574.7 | -559.6 | 470.6 | 2 | 2 | (unnamed) — footway 45779956 | step 1.59 m |
| 20 | ledge | terrain | 486.4 | -574 | 506.6 | 2 | 2 | (unnamed) — footway 360123305 | step 0.6 m |
| 21 | ledge | terrain | 492.6 | -570.2 | 507.0 | 2 | 2 | (unnamed) — footway 360123305 | step 0.64 m |
| 22 | ledge | terrain | 499.5 | -566 | 506.4 | 2 | 2 | (unnamed) — footway 360123305 | step 0.64 m |
| 23 | ledge | terrain | 517.6 | -554.9 | 505.6 | 2 | 2 | (unnamed) — footway 360123305 | step 1.31 m |
| 24 | ledge | bridges | -253.9 | -767.5 | 484.6 | 2 | 1 | (unnamed) — footway 1068999150 | step 1.06 m (deck seam) |
| 25 | ledge | terrain | 69.4 | 96.6 | 440.8 | 2 | 1 | (unnamed) — path 53289878 | step 1.11 m |
| 26 | fall-through | bridges | 21.3 | -1015.3 | 514.6 | 1 | 0 | (unnamed) — footway 110450763 | y jump -4.93 m |
| 27 | water | terrain | -566.8 | 951 | 372.1 | 1 | 0 | (unnamed) — footway 68906789 | water |
| 28 | water | terrain | -333.1 | 838.7 | 372.2 | 1 | 0 | (unnamed) — footway 338980343 | water |
| 29 | water | terrain | -203.1 | 793.7 | 372.2 | 1 | 0 | (unnamed) — footway 345037916 | water |
| 30 | water | bridges | 599.1 | 1038.6 | 372.2 | 1 | 0 | (unnamed) — footway 24838233 | water |

## Docks

21/21 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").


## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
