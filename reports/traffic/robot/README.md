# Robot cyclist — where riders get stuck

Generated 2026-12-22T22:14:51.227Z by `node tools/robot.mjs --quick --out reports/traffic/robot` in 9.7 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

Excluded ways: 16 of 16 listed (`reports/buildings-fix/exclude-ways.json`). Limits: a route gives up after 6 hops or 240 s; a failed target is tried 2× at most, and the next route teleports out of the failure spot.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 499.1 | 5923 | 93831 s | 344 | 167 | 6011/6021 ways (99.8 %), both directions 48.8 %, 302.3/302.7 km of way; 48 teleports to disconnected ways; 34 escapes after a failed route, 16 retries, 11 targets given up |
| explore | 4.1 | 9 | 656 s | 2 | 1 | 4 rides × 120 s, seed 1, legs {"node":4,"square":3,"cut":2} |
| docks | 9.8 | 21 | 1647 s | 5 | 2 | 21/21 dock→dock rides arrived |

## Counts (104 actionable spots of 202 clusters, 381 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 50 |
| ledge | 41 |
| fall-through | 7 |
| water | 6 |
| unclimbable | 0 |
| stuck | 0 |

| suggested owner | spots |
|---|---:|
| buildings | 32 |
| roads | 0 |
| bridges | 13 |
| props | 11 |
| trees | 4 |
| docks | 0 |
| terrain | 44 |
| physics | 0 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | wall-on-way | props | 832.5 | 199.4 | 434.3 | 5 | 5 | Chemin de Pierraz-Portay — residential 24813763 | wall `rail-fence` crossing the way |
| 2 | wall-on-way | props | 829.6 | 208.8 | 434.5 | 4 | 4 | Chemin de Pierraz-Portay — residential 24813763 | wall `rail-fence` crossing the way |
| 3 | wall-on-way | buildings | 528 | -574.3 | 510.0 | 4 | 4 | (unnamed) — footway 360123305 | building `building:1012` crossing the way |
| 4 | wall-on-way | bridges | 80.1 | -705.8 | 489.5 | 3 | 3 | Ruelle du Flon — footway 298634583 | railing `chain/375289921` crossing the way |
| 5 | wall-on-way | bridges | -853.5 | -856.2 | 471.4 | 3 | 3 | (unnamed) — service 103040963 | railing `metro:m1` crossing the way |
| 6 | fall-through | buildings | 458.7 | -620.6 | 509.3 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 7 | fall-through | buildings | 468 | -616.3 | 509.4 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 8 | fall-through | buildings | 475 | -610.1 | 508.8 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 9 | fall-through | buildings | 476.9 | -601.1 | 506.5 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 10 | fall-through | buildings | 483.8 | -594.3 | 505.8 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 11 | fall-through | buildings | 486 | -585.8 | 504.5 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 12 | water | terrain | -813.9 | 667.1 | 371.9 | 2 | 0 | (unnamed) — steps 956063203 | water |
| 13 | ledge | terrain | -782.7 | -572.5 | 460.3 | 2 | 2 | (unnamed) — footway 46532116 | step 1.34 m |
| 14 | ledge | bridges | -202.4 | -766 | 487.6 | 2 | 2 | (unnamed) — footway 934480369 | step 1.76 m (deck seam) |
| 15 | wall-on-way | props | 412.2 | 113.6 | 446.9 | 2 | 2 | Chemin de Montolivet — residential 1243248405 | wall `rail-fence` crossing the way |
| 16 | wall-on-way | buildings | 565.6 | -32.8 | 474.1 | 2 | 2 | (unnamed) — service 48358974 | building `building:1754` crossing the way |
| 17 | wall-on-way | bridges | -728 | -966.5 | 477.5 | 2 | 2 | (unnamed) — footway 988892738 | wall `outline/934480362/pier` crossing the way |
| 18 | wall-on-way | buildings | -516.3 | 95 | 414.1 | 2 | 2 | (unnamed) — service 1566675277 | building `building:1895` crossing the way |
| 19 | wall-on-way | buildings | -494.9 | 1016.5 | 374.0 | 2 | 2 | (unnamed) — footway 1388024388 | building `building:2753` crossing the way |
| 20 | wall-on-way | props | 222.5 | -734.5 | 510.1 | 2 | 2 | (unnamed) — footway 1086374543 | wall `outline/1265082474/obelisk` crossing the way |
| 21 | wall-on-way | bridges | -272.8 | -722.1 | 480.0 | 2 | 2 | (unnamed) — footway 871158718 | railing `chain/864114865` |
| 22 | wall-on-way | buildings | 65.3 | -740.2 | 484.8 | 2 | 2 | (unnamed) — steps 375289899 | building `building:893` |
| 23 | wall-on-way | props | 413.1 | 103.4 | 448.3 | 2 | 2 | Chemin de Montolivet — residential 1550317783 | wall `rail-fence` crossing the way |
| 24 | wall-on-way | buildings | 1072.1 | -153.9 | 485.0 | 2 | 2 | (unnamed) — service 48246286 | building `building:1618` crossing the way |
| 25 | ledge | terrain | -1208.5 | -646.6 | 465.9 | 2 | 2 | (unnamed) — steps 86033697 | step 0.9 m |
| 26 | ledge | terrain | -630.8 | -577.8 | 466.6 | 2 | 2 | (unnamed) — footway 45779956 | step 0.82 m |
| 27 | ledge | terrain | -624.9 | -575.9 | 466.9 | 2 | 2 | (unnamed) — footway 45779956 | step 0.68 m |
| 28 | ledge | terrain | -618.7 | -573.8 | 466.9 | 2 | 2 | (unnamed) — footway 45779956 | step 2.04 m |
| 29 | ledge | terrain | -612.7 | -571.9 | 468.4 | 2 | 2 | (unnamed) — footway 45779956 | step 1.85 m |
| 30 | ledge | terrain | -606.7 | -570 | 468.7 | 2 | 2 | (unnamed) — footway 45779956 | step 1.68 m |

## Docks

21/21 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").


## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
