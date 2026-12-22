# Robot cyclist — where riders get stuck

Generated 2026-12-22T19:42:54.932Z by `node tools/robot.mjs --out reports/robot --quiet` in 18.4 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

Excluded ways: 16 of 16 listed (`reports/buildings-fix/exclude-ways.json`). Limits: a route gives up after 6 hops or 240 s; a failed target is tried 2× at most, and the next route teleports out of the failure spot.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 776.3 | 12068 | 151548 s | 513 | 233 | 6019/6021 ways (100.0 %), both directions 99.8 %, 302.6/302.7 km of way; 50 teleports to disconnected ways; 67 escapes after a failed route, 27 retries, 14 targets given up |
| explore | 41.7 | 106 | 6809 s | 20 | 12 | 24 rides × 240 s, seed 1, legs {"node":27,"square":47,"cut":32} |
| docks | 33.4 | 63 | 5586 s | 30 | 16 | 62/63 dock→dock rides arrived |

## Counts (150 actionable spots of 333 clusters, 594 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 65 |
| ledge | 65 |
| fall-through | 12 |
| water | 8 |
| unclimbable | 0 |
| stuck | 0 |

| suggested owner | spots |
|---|---:|
| buildings | 52 |
| roads | 0 |
| bridges | 36 |
| props | 1 |
| trees | 1 |
| docks | 0 |
| terrain | 60 |
| physics | 0 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | fall-through | buildings | 459.2 | -620.5 | 509.3 | 3 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 2 | ledge | terrain | -354.7 | -837.7 | 480.7 | 4 | 4 | (unnamed) — footway 363725083 | step 1.82 m |
| 3 | ledge | terrain | 210.5 | -523.8 | 496.9 | 4 | 4 | (unnamed) — footway 1148049227 | step 0.65 m |
| 4 | ledge | terrain | -214.8 | -735.6 | 481.8 | 4 | 4 | (unnamed) — footway 1068999148 | step 0.72 m |
| 5 | water | terrain | -813.2 | 667.8 | 372.2 | 3 | 0 | (unnamed) — steps 956063203 | water |
| 6 | water | terrain | -566.8 | 950.9 | 372.2 | 3 | 0 | (unnamed) — footway 68906789 | water |
| 7 | wall-on-way | bridges | -221.1 | -725 | 492.4 | 3 | 3 | Ruelle du Grand-Pont — pedestrian 1253965727 | railing `outline/934480363` crossing the way |
| 8 | wall-on-way | bridges | 79.5 | -705.5 | 489.3 | 3 | 3 | (unnamed) — footway 375289921 | railing `chain/375289921` crossing the way |
| 9 | ledge | terrain | -286.9 | -220.3 | 440.5 | 3 | 3 | Passage des Saugettes — residential 26367629 | step 3.16 m |
| 10 | ledge | terrain | 234.2 | -526.3 | 501.2 | 3 | 3 | (unnamed) — footway 1148049227 | step 1.14 m |
| 11 | wall-on-way | buildings | 1072.2 | -153.1 | 484.3 | 3 | 2 | (unnamed) — service 48246286 | building `building:1618` crossing the way |
| 12 | ledge | terrain | 231 | -728.9 | 513.3 | 3 | 2 | Pont Charles-Bessières — unclassified 5119053 | step 1.02 m |
| 13 | ledge | terrain | -1119.4 | -1304.7 | 489.8 | 3 | 2 | (unnamed) — footway 1358627124 | step 0.81 m |
| 14 | ledge | terrain | 69.3 | 96.5 | 440.7 | 3 | 2 | (unnamed) — path 53289878 | step 1.11 m |
| 15 | fall-through | buildings | 468 | -616.3 | 509.4 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 16 | fall-through | buildings | 475 | -610.1 | 508.8 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 17 | fall-through | buildings | 476.9 | -601.2 | 506.5 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 18 | fall-through | buildings | 483.8 | -594.3 | 505.8 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 19 | fall-through | buildings | 486 | -585.8 | 504.5 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 20 | fall-through | buildings | 345.7 | -333.4 | 482.1 | 2 | 0 | (unnamed) — footway 48473261 | inside building `building:1361` |
| 21 | water | terrain | -203.2 | 794.9 | 372.2 | 2 | 0 | (unnamed) — footway 345037916 | water |
| 22 | water | bridges | 596.4 | 1037.5 | 372.2 | 2 | 0 | (unnamed) — footway 24838233 | water |
| 23 | ledge | terrain | 177.9 | -1248.6 | 524.1 | 2 | 2 | (unnamed) — steps 126785736 | step 0.73 m |
| 24 | ledge | terrain | -587.5 | -563 | 469.7 | 2 | 2 | (unnamed) — footway 45779956 | step 1.61 m |
| 25 | ledge | terrain | -266.3 | -685.8 | 483.1 | 2 | 2 | (unnamed) — footway 864114861 | step 0.71 m |
| 26 | ledge | terrain | 21.2 | -1015.3 | 513.8 | 2 | 2 | (unnamed) — footway 110450763 | step 0.68 m |
| 27 | wall-on-way | props | 172.7 | -807.9 | 510.6 | 2 | 2 | (unnamed) — footway 347619285 | wall `wall` |
| 28 | wall-on-way | buildings | 565.6 | -32.8 | 472.9 | 2 | 2 | (unnamed) — service 48358974 | building `building:1754` crossing the way |
| 29 | wall-on-way | buildings | -748.1 | -512.9 | 443.2 | 2 | 2 | (unnamed) — steps 1077688689 | building `building:1099` crossing the way |
| 30 | wall-on-way | bridges | -731.3 | -961 | 477.5 | 2 | 2 | (unnamed) — footway 1358631296 | wall `outline/934480362/pier` crossing the way |

## Docks

62/63 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").

- gare-sud → st-francois: failed:timeout; blocked at #9 ledge (-286.9, -220.3) step 3.16 m

## In-game autopilot (`?robot=<seed>`)

Last check (`node tools/robot-browser.mjs --seconds 60`, http://127.0.0.1:5223/?robot=1): 358 m ridden in 60 s, 2 routes, 0 hops, 0 problems {}, 0 page errors, 59.9 fps. Screenshots: `autopilot-20s.png`, `autopilot-40s.png`, `autopilot-60s.png`. In the page: `window.__game.robot` → `{ stuck: [...], distance, time, summary(), clusters() }`.

## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
