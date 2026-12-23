# Robot cyclist — where riders get stuck

Generated 2026-12-23T11:07:33.954Z by `node tools/robot.mjs --quick --out reports/fix-w14/metro/robot` in 9.7 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

Excluded ways: 32 of 66 listed (`reports/buildings-fix/exclude-ways.json`); not in roads.json: 956209884, 956209885, 956209888, 956209890, 956209887, 956209889, 744363587, 744363588, 744363592, 744363593, 744363595, 744363600, 744363601, 744363602, 744363608, 744363609, 744363611, 956197553, 956197554, 956197568, 956209880, 956209881, 744363591, 744363599, 744363605, 744363610, 956197550, 956197559, 956197565, 956197566, 956197567, 956197569, 956209882, 956209883. Limits: a route gives up after 6 hops or 240 s; a failed target is tried 2× at most, and the next route teleports out of the failure spot.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 504.1 | 5885 | 94155 s | 279 | 150 | 5994/5997 ways (99.9 %), both directions 48.5 %, 301.8/301.9 km of way; 50 teleports to disconnected ways; 11 escapes after a failed route, 4 retries, 4 targets given up |
| explore | 3.7 | 7 | 620 s | 0 | 0 | 4 rides × 120 s, seed 1, legs {"node":3,"square":3,"cut":1} |
| docks | 8.0 | 21 | 1354 s | 0 | 0 | 21/21 dock→dock rides arrived |

## Counts (66 actionable spots of 167 clusters, 258 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 21 |
| ledge | 39 |
| fall-through | 0 |
| water | 6 |
| unclimbable | 0 |
| stuck | 0 |

| suggested owner | spots |
|---|---:|
| buildings | 6 |
| roads | 0 |
| bridges | 12 |
| props | 5 |
| trees | 2 |
| docks | 0 |
| terrain | 41 |
| physics | 0 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | wall-on-way | bridges | -854.4 | -856.4 | 471.4 | 3 | 3 | (unnamed) — service 103040963 | railing `metro:m1` crossing the way |
| 2 | wall-on-way | bridges | 79.1 | -706.9 | 488.2 | 3 | 3 | Ruelle du Flon — footway 298634583 | railing `chain/375289921` |
| 3 | ledge | terrain | -1208.1 | -646.4 | 465.8 | 3 | 3 | (unnamed) — steps 86033697 | step 0.9 m |
| 4 | ledge | terrain | -1111.4 | -1300.2 | 492.3 | 3 | 3 | (unnamed) — footway 1164427998 | step 0.98 m |
| 5 | water | terrain | -813.8 | 667.1 | 371.9 | 2 | 0 | (unnamed) — steps 956063203 | water |
| 6 | ledge | terrain | 507 | -561.4 | 507.3 | 2 | 4 | (unnamed) — footway 360123305 | step 0.6 m |
| 7 | ledge | terrain | -782.8 | -572.2 | 460.5 | 2 | 2 | (unnamed) — footway 46532116 | step 1.44 m |
| 8 | wall-on-way | bridges | -273.1 | -721.9 | 480.0 | 2 | 2 | (unnamed) — footway 871158718 | railing `chain/864114865` |
| 9 | wall-on-way | buildings | -589.4 | 784.6 | 374.8 | 2 | 2 | (unnamed) — footway 796231203 | building `metro:door` crossing the way |
| 10 | wall-on-way | props | 164.7 | -797.3 | 514.8 | 2 | 2 | (unnamed) — footway 1086374543 | wall `outline/1265082474/obelisk` crossing the way |
| 11 | ledge | terrain | 523.5 | -563.3 | 506.7 | 2 | 2 | (unnamed) — footway 360123305 | step 0.63 m |
| 12 | ledge | terrain | 486.4 | -574 | 506.6 | 2 | 2 | (unnamed) — footway 360123305 | step 0.6 m |
| 13 | ledge | terrain | 492.6 | -570.2 | 507.0 | 2 | 2 | (unnamed) — footway 360123305 | step 0.64 m |
| 14 | ledge | terrain | 499.5 | -566 | 506.4 | 2 | 2 | (unnamed) — footway 360123305 | step 0.64 m |
| 15 | ledge | terrain | 517.6 | -554.9 | 505.6 | 2 | 2 | (unnamed) — footway 360123305 | step 1.31 m |
| 16 | ledge | bridges | -254.2 | -768 | 484.6 | 2 | 1 | (unnamed) — footway 1068999150 | step 1.33 m (deck seam) |
| 17 | wall-on-way | props | -503.3 | 448.6 | 398.4 | 2 | 1 | Rue des Fontenailles — pedestrian 25119018 | prop `metro:totem` crossing the way |
| 18 | ledge | terrain | -661.7 | -588 | 467.4 | 2 | 1 | (unnamed) — footway 1394931027 | step 1.71 m |
| 19 | water | terrain | -957.6 | 831.9 | 372.2 | 1 | 0 | Quai de la Nautique — footway 32851947 | water |
| 20 | water | terrain | -566.8 | 951 | 372.1 | 1 | 0 | (unnamed) — footway 68906789 | water |
| 21 | water | terrain | -333.1 | 838.9 | 372.2 | 1 | 0 | (unnamed) — footway 338980343 | water |
| 22 | water | terrain | -203.1 | 793.7 | 372.2 | 1 | 0 | (unnamed) — footway 345037916 | water |
| 23 | water | bridges | 599.1 | 1038.6 | 372.1 | 1 | 0 | (unnamed) — footway 24838233 | water |
| 24 | ledge | terrain | -1114.4 | -1304.5 | 494.5 | 1 | 1 | (unnamed) — footway 1164427998 | step 1.58 m |
| 25 | wall-on-way | buildings | -282.9 | -786.2 | 481.4 | 1 | 1 | (unnamed) — footway 938961587 | building `metro:door` crossing the way |
| 26 | ledge | terrain | -815.5 | -838.8 | 471.5 | 1 | 1 | (unnamed) — footway 700077602 | step 0.94 m |
| 27 | ledge | terrain | -668.6 | -590 | 467.1 | 1 | 1 | (unnamed) — footway 1394931027 | step 1.93 m |
| 28 | ledge | terrain | -250.8 | -658.2 | 483.0 | 1 | 1 | Escaliers du Grand-Pont — footway 128555678 | step 1.08 m |
| 29 | wall-on-way | bridges | -1169.5 | -561.9 | 445.1 | 1 | 1 | (unnamed) — footway 1266301414 | wall `outline/1265082473/pier` crossing the way |
| 30 | wall-on-way | props | -846 | -859.9 | 471.2 | 1 | 1 | (unnamed) — footway 584711583 | wall `metro:m1` crossing the way |

## Docks

21/21 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").


## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
