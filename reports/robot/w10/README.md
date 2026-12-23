# Robot cyclist — where riders get stuck

Generated 2026-12-23T02:51:00.640Z by `node tools/robot.mjs --quick --out reports/robot/w10` in 9.3 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

Excluded ways: 16 of 16 listed (`reports/buildings-fix/exclude-ways.json`). Limits: a route gives up after 6 hops or 240 s; a failed target is tried 2× at most, and the next route teleports out of the failure spot.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 503.7 | 5924 | 94279 s | 306 | 145 | 6011/6021 ways (99.8 %), both directions 48.5 %, 302.3/302.7 km of way; 50 teleports to disconnected ways; 33 escapes after a failed route, 16 retries, 11 targets given up |
| explore | 3.7 | 10 | 623 s | 3 | 0 | 4 rides × 120 s, seed 1, legs {"node":4,"square":3,"cut":3} |
| docks | 9.5 | 21 | 1552 s | 0 | 0 | 21/21 dock→dock rides arrived |

## Counts (106 actionable spots of 202 clusters, 348 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 55 |
| ledge | 34 |
| fall-through | 11 |
| water | 6 |
| unclimbable | 0 |
| stuck | 0 |

| suggested owner | spots |
|---|---:|
| buildings | 37 |
| roads | 0 |
| bridges | 13 |
| props | 17 |
| trees | 3 |
| docks | 0 |
| terrain | 36 |
| physics | 0 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | fall-through | buildings | 461.2 | -624.8 | 510.4 | 3 | 1 | (unnamed) — footway 304691295 | inside building `building:1012` |
| 2 | wall-on-way | bridges | -1164.3 | -565.4 | 446.9 | 3 | 3 | (unnamed) — footway 1266301414 | wall `outline/1265082473/pier` crossing the way |
| 3 | wall-on-way | bridges | -854.4 | -856.4 | 471.4 | 3 | 3 | (unnamed) — service 103040963 | railing `metro:m1` crossing the way |
| 4 | wall-on-way | bridges | 79.7 | -705.8 | 489.3 | 3 | 3 | Ruelle du Flon — footway 298634583 | railing `chain/375289921` crossing the way |
| 5 | ledge | terrain | -1208.4 | -646.3 | 464.9 | 3 | 3 | (unnamed) — steps 86033697 | step 0.9 m |
| 6 | fall-through | buildings | 467.1 | -616.8 | 509.4 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 7 | fall-through | buildings | 474.8 | -610.9 | 508.9 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 8 | fall-through | buildings | 476.1 | -601.9 | 506.6 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 9 | fall-through | buildings | 483.3 | -595.2 | 505.9 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 10 | fall-through | buildings | 486.5 | -587.5 | 504.9 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 11 | water | terrain | -813.9 | 667.1 | 371.9 | 2 | 0 | (unnamed) — steps 956063203 | water |
| 12 | ledge | terrain | -617.7 | -573.5 | 467.9 | 2 | 4 | (unnamed) — footway 45779956 | step 0.64 m |
| 13 | ledge | terrain | -628.2 | -576.9 | 467.4 | 2 | 3 | (unnamed) — footway 45779956 | step 0.63 m |
| 14 | ledge | terrain | -782.8 | -572.2 | 460.5 | 2 | 2 | (unnamed) — footway 46532116 | step 1.44 m |
| 15 | wall-on-way | bridges | -273.2 | -721.9 | 480.0 | 2 | 2 | (unnamed) — footway 871158718 | railing `chain/864114865` |
| 16 | ledge | terrain | 221.5 | -730.8 | 498.8 | 2 | 2 | (unnamed) — steps 340412366 | step 0.69 m |
| 17 | wall-on-way | buildings | 565.6 | -32.8 | 474.1 | 2 | 2 | (unnamed) — service 48358974 | building `building:1754` crossing the way |
| 18 | wall-on-way | buildings | -516.3 | 95 | 414.1 | 2 | 2 | (unnamed) — service 1566675277 | building `building:1895` crossing the way |
| 19 | wall-on-way | buildings | 67.4 | -740.2 | 484.9 | 2 | 2 | (unnamed) — footway 375289926 | building `building:893` |
| 20 | ledge | terrain | 224 | -732.5 | 502.2 | 2 | 2 | (unnamed) — footway 1086374544 | step 0.75 m |
| 21 | wall-on-way | buildings | 527.9 | -574.2 | 510.0 | 2 | 2 | (unnamed) — footway 360123305 | building `building:1012` crossing the way |
| 22 | wall-on-way | buildings | 1072.1 | -153.9 | 485.0 | 2 | 2 | (unnamed) — service 48246286 | building `building:1618` crossing the way |
| 23 | ledge | terrain | 69 | 96.2 | 440.7 | 2 | 2 | (unnamed) — path 53289878 | step 1.11 m |
| 24 | wall-on-way | buildings | 463.2 | -629.5 | 511.5 | 2 | 1 | (unnamed) — footway 304691295 | building `building:1012` crossing the way |
| 25 | ledge | terrain | 245.3 | -522 | 499.3 | 2 | 1 | (unnamed) — footway 338130539 | step 0.65 m |
| 26 | ledge | terrain | 121.5 | -1266.3 | 516.5 | 2 | 1 | Place du Tunnel — secondary 27336568 | step 0.64 m |
| 27 | fall-through | buildings | 445.9 | -601.6 | 505.3 | 1 | 0 | (unnamed) — footway 304691295 | inside building `building:1012` |
| 28 | fall-through | buildings | 451.2 | -610.2 | 507.1 | 1 | 0 | (unnamed) — footway 304691295 | inside building `building:1012` |
| 29 | fall-through | buildings | 456.4 | -618.7 | 508.8 | 1 | 0 | (unnamed) — footway 304691295 | inside building `building:1012` |
| 30 | fall-through | bridges | 21.3 | -1015.3 | 514.6 | 1 | 0 | (unnamed) — footway 110450763 | y jump -4.88 m |

## Docks

21/21 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").


## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
