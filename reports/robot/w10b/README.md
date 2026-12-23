# Robot cyclist — where riders get stuck

Generated 2026-12-23T03:08:17.743Z by `node tools/robot.mjs --quick --out reports/robot/w10b` in 9.1 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

Excluded ways: 16 of 16 listed (`reports/buildings-fix/exclude-ways.json`). Limits: a route gives up after 6 hops or 240 s; a failed target is tried 2× at most, and the next route teleports out of the failure spot.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 502.7 | 5929 | 94066 s | 302 | 140 | 6010/6021 ways (99.8 %), both directions 48.3 %, 302.3/302.7 km of way; 51 teleports to disconnected ways; 33 escapes after a failed route, 16 retries, 11 targets given up |
| explore | 5.2 | 11 | 814 s | 0 | 0 | 4 rides × 120 s, seed 1, legs {"node":5,"square":4,"cut":2} |
| docks | 9.5 | 21 | 1558 s | 1 | 0 | 21/21 dock→dock rides arrived |

## Counts (96 actionable spots of 198 clusters, 338 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 42 |
| ledge | 38 |
| fall-through | 10 |
| water | 6 |
| unclimbable | 0 |
| stuck | 0 |

| suggested owner | spots |
|---|---:|
| buildings | 38 |
| roads | 0 |
| bridges | 12 |
| props | 1 |
| trees | 4 |
| docks | 0 |
| terrain | 41 |
| physics | 0 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | fall-through | buildings | 461.2 | -624.8 | 510.4 | 3 | 1 | (unnamed) — footway 304691295 | inside building `building:1012` |
| 2 | wall-on-way | bridges | -1164.3 | -565.4 | 446.9 | 3 | 3 | (unnamed) — footway 1266301414 | wall `outline/1265082473/pier` crossing the way |
| 3 | wall-on-way | bridges | 79.7 | -705.8 | 489.3 | 3 | 3 | Ruelle du Flon — footway 298634583 | railing `chain/375289921` crossing the way |
| 4 | fall-through | buildings | 467.1 | -616.8 | 509.4 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 5 | fall-through | buildings | 474.8 | -610.9 | 508.9 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 6 | fall-through | buildings | 476.1 | -601.9 | 506.6 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 7 | fall-through | buildings | 483.3 | -595.2 | 505.9 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 8 | fall-through | buildings | 486.5 | -587.5 | 504.9 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 9 | water | terrain | -813.8 | 667.1 | 371.9 | 2 | 0 | (unnamed) — steps 956063203 | water |
| 10 | ledge | terrain | -782.8 | -572.2 | 460.5 | 2 | 2 | (unnamed) — footway 46532116 | step 1.44 m |
| 11 | wall-on-way | bridges | -273.2 | -721.9 | 480.0 | 2 | 2 | (unnamed) — footway 871158718 | railing `chain/864114865` |
| 12 | ledge | terrain | 221.5 | -730.8 | 498.9 | 2 | 2 | (unnamed) — steps 340412366 | step 0.69 m |
| 13 | wall-on-way | buildings | 565.6 | -32.8 | 474.1 | 2 | 2 | (unnamed) — service 48358974 | building `building:1754` crossing the way |
| 14 | wall-on-way | buildings | -516.3 | 95 | 414.1 | 2 | 2 | (unnamed) — service 1566675277 | building `building:1895` crossing the way |
| 15 | wall-on-way | buildings | 67.4 | -740.2 | 484.9 | 2 | 2 | (unnamed) — footway 375289926 | building `building:893` |
| 16 | ledge | terrain | 224 | -732.5 | 502.2 | 2 | 2 | (unnamed) — footway 1086374544 | step 0.75 m |
| 17 | wall-on-way | buildings | 527.9 | -574.2 | 510.0 | 2 | 2 | (unnamed) — footway 360123305 | building `building:1012` crossing the way |
| 18 | wall-on-way | buildings | 1072.1 | -153.9 | 485.0 | 2 | 2 | (unnamed) — service 48246286 | building `building:1618` crossing the way |
| 19 | ledge | terrain | -1208.5 | -646.6 | 465.9 | 2 | 2 | (unnamed) — steps 86033697 | step 0.9 m |
| 20 | ledge | terrain | -630.8 | -577.8 | 466.6 | 2 | 2 | (unnamed) — footway 45779956 | step 0.92 m |
| 21 | ledge | terrain | -624.9 | -575.9 | 466.9 | 2 | 2 | (unnamed) — footway 45779956 | step 0.63 m |
| 22 | ledge | terrain | -618.7 | -573.8 | 466.9 | 2 | 2 | (unnamed) — footway 45779956 | step 2.04 m |
| 23 | ledge | terrain | -612.7 | -571.9 | 468.4 | 2 | 2 | (unnamed) — footway 45779956 | step 1.85 m |
| 24 | ledge | terrain | -606.7 | -570 | 468.7 | 2 | 2 | (unnamed) — footway 45779956 | step 1.68 m |
| 25 | ledge | terrain | -600.7 | -568 | 469.4 | 2 | 2 | (unnamed) — footway 45779956 | step 1.74 m |
| 26 | ledge | terrain | -586.7 | -563.5 | 470.4 | 2 | 2 | (unnamed) — footway 45779956 | step 1.61 m |
| 27 | ledge | terrain | -354.9 | -836.8 | 480.6 | 2 | 2 | (unnamed) — footway 616879526 | step 1.77 m |
| 28 | ledge | terrain | 69 | 96.2 | 440.7 | 2 | 2 | (unnamed) — path 53289878 | step 1.11 m |
| 29 | wall-on-way | buildings | 463.2 | -629.5 | 511.5 | 2 | 1 | (unnamed) — footway 304691295 | building `building:1012` crossing the way |
| 30 | ledge | terrain | 121.5 | -1266.3 | 516.5 | 2 | 1 | Place du Tunnel — secondary 27336568 | step 0.64 m |

## Docks

21/21 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").


## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
