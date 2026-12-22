# Robot cyclist — where riders get stuck

Generated 2026-12-22T20:21:09.873Z by `node tools/robot.mjs --out reports/heroes/robot --quick` in 9.4 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

Excluded ways: 16 of 16 listed (`reports/buildings-fix/exclude-ways.json`). Limits: a route gives up after 6 hops or 240 s; a failed target is tried 2× at most, and the next route teleports out of the failure spot.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 501.4 | 5922 | 93820 s | 294 | 136 | 6012/6021 ways (99.9 %), both directions 48.6 %, 302.5/302.7 km of way; 48 teleports to disconnected ways; 30 escapes after a failed route, 13 retries, 9 targets given up |
| explore | 5.7 | 12 | 869 s | 0 | 0 | 4 rides × 120 s, seed 1, legs {"node":5,"square":2,"cut":5} |
| docks | 9.3 | 21 | 1552 s | 3 | 0 | 20/21 dock→dock rides arrived |

## Counts (97 actionable spots of 187 clusters, 330 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 37 |
| ledge | 43 |
| fall-through | 10 |
| water | 6 |
| unclimbable | 1 |
| stuck | 0 |

| suggested owner | spots |
|---|---:|
| buildings | 35 |
| roads | 0 |
| bridges | 15 |
| props | 0 |
| trees | 2 |
| docks | 0 |
| terrain | 44 |
| physics | 1 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | fall-through | buildings | 461.2 | -624.8 | 510.4 | 3 | 1 | (unnamed) — footway 304691295 | inside building `building:1012` |
| 2 | ledge | terrain | -355.8 | -839.1 | 481.0 | 3 | 3 | (unnamed) — footway 363725083 | step 1.51 m |
| 3 | wall-on-way | bridges | 80.1 | -705.8 | 489.5 | 3 | 3 | Ruelle du Flon — footway 298634583 | railing `chain/375289921` |
| 4 | ledge | terrain | -214.7 | -735.5 | 481.0 | 3 | 3 | (unnamed) — footway 1068999148 | step 0.77 m |
| 5 | wall-on-way | bridges | -1169 | -563.4 | 445.4 | 3 | 2 | (unnamed) — footway 1266301414 | wall `outline/1265082473/pier` crossing the way |
| 6 | ledge | terrain | 69.6 | 96.7 | 440.8 | 3 | 1 | (unnamed) — path 53289878 | step 1.12 m |
| 7 | fall-through | buildings | 467.1 | -616.8 | 509.4 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 8 | fall-through | buildings | 474.8 | -610.9 | 508.9 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 9 | fall-through | buildings | 476.1 | -601.9 | 506.6 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 10 | fall-through | buildings | 483.3 | -595.2 | 505.9 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 11 | fall-through | buildings | 486.5 | -587.5 | 504.9 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 12 | water | terrain | -813.8 | 667.1 | 371.9 | 2 | 0 | (unnamed) — steps 956063203 | water |
| 13 | ledge | terrain | -617.7 | -573.5 | 467.9 | 2 | 4 | (unnamed) — footway 45779956 | step 0.64 m |
| 14 | ledge | terrain | -628.2 | -576.9 | 467.4 | 2 | 3 | (unnamed) — footway 45779956 | step 0.63 m |
| 15 | ledge | terrain | -782.7 | -572.5 | 460.3 | 2 | 2 | (unnamed) — footway 46532116 | step 1.34 m |
| 16 | ledge | terrain | 221.5 | -732 | 499.6 | 2 | 2 | (unnamed) — steps 340412366 | step 0.69 m |
| 17 | wall-on-way | buildings | 565.6 | -32.8 | 474.1 | 2 | 2 | (unnamed) — service 48358974 | building `building:1754` crossing the way |
| 18 | wall-on-way | buildings | -516.3 | 95 | 414.1 | 2 | 2 | (unnamed) — service 1566675277 | building `building:1895` crossing the way |
| 19 | wall-on-way | buildings | -494.9 | 1016.5 | 374.0 | 2 | 2 | (unnamed) — footway 1388024388 | building `building:2753` crossing the way |
| 20 | wall-on-way | bridges | -272.8 | -722.1 | 480.0 | 2 | 2 | (unnamed) — footway 871158718 | railing `chain/864114865` |
| 21 | wall-on-way | buildings | 67.4 | -740.2 | 484.9 | 2 | 2 | (unnamed) — footway 375289926 | building `building:893` |
| 22 | wall-on-way | buildings | 527.9 | -574.2 | 510.0 | 2 | 2 | (unnamed) — footway 360123305 | building `building:1012` crossing the way |
| 23 | wall-on-way | buildings | 1072.1 | -153.9 | 485.0 | 2 | 2 | (unnamed) — service 48246286 | building `building:1618` crossing the way |
| 24 | ledge | terrain | -668.9 | -590.5 | 467.1 | 2 | 2 | (unnamed) — footway 1394931027 | step 0.61 m |
| 25 | ledge | terrain | -654.7 | -585.7 | 466.3 | 2 | 2 | (unnamed) — footway 1394931027 | step 2.07 m |
| 26 | wall-on-way | buildings | 158.5 | -711.4 | 493.5 | 2 | 2 | (unnamed) — footway 362585308 | building `building:936` |
| 27 | wall-on-way | buildings | 463.2 | -629.5 | 511.5 | 2 | 1 | (unnamed) — footway 304691295 | building `building:1012` crossing the way |
| 28 | ledge | terrain | 121.5 | -1266.3 | 516.5 | 2 | 1 | Place du Tunnel — secondary 27336568 | step 0.64 m |
| 29 | ledge | terrain | -662.9 | -588.4 | 467.9 | 2 | 0 | (unnamed) — footway 1394931027 | step 0.94 m |
| 30 | fall-through | buildings | 445.9 | -601.6 | 505.3 | 1 | 0 | (unnamed) — footway 304691295 | inside building `building:1012` |

## Docks

20/21 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").

- mirabeau → schnegg: failed:blocked; blocked at #79 ledge (203.9, -502.9) step 1.85 m

## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
