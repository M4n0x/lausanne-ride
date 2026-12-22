# Robot cyclist — where riders get stuck

Generated 2026-12-22T22:45:37.387Z by `node tools/robot.mjs` in 14.6 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

Excluded ways: 16 of 16 listed (`reports/buildings-fix/exclude-ways.json`). Limits: a route gives up after 6 hops or 240 s; a failed target is tried 2× at most, and the next route teleports out of the failure spot.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 776.8 | 12072 | 152119 s | 539 | 243 | 6018/6021 ways (100.0 %), both directions 99.8 %, 302.5/302.7 km of way; 52 teleports to disconnected ways; 73 escapes after a failed route, 31 retries, 16 targets given up |
| explore | 42.6 | 111 | 7151 s | 33 | 16 | 24 rides × 240 s, seed 1, legs {"node":21,"square":54,"cut":36} |
| docks | 33.5 | 63 | 5508 s | 27 | 12 | 61/63 dock→dock rides arrived |

## Counts (165 actionable spots of 328 clusters, 632 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 81 |
| ledge | 64 |
| fall-through | 12 |
| water | 8 |
| unclimbable | 0 |
| stuck | 0 |

| suggested owner | spots |
|---|---:|
| buildings | 51 |
| roads | 0 |
| bridges | 35 |
| props | 5 |
| trees | 14 |
| docks | 0 |
| terrain | 60 |
| physics | 0 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | ledge | bridges | 172.3 | -806.1 | 509.6 | 5 | 5 | (unnamed) — footway 916821925 | step 0.63 m (deck seam) |
| 2 | ledge | terrain | 69.3 | 96.5 | 440.7 | 5 | 3 | (unnamed) — path 53289878 | step 1.12 m |
| 3 | fall-through | buildings | 459.2 | -620.5 | 509.3 | 3 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 4 | wall-on-way | bridges | -252.9 | -770.5 | 491.2 | 4 | 4 | (unnamed) — footway 1068999150 | railing `outline/934480363` crossing the way |
| 5 | ledge | terrain | 210.3 | -523.8 | 496.9 | 4 | 4 | (unnamed) — footway 1148049227 | step 0.66 m |
| 6 | wall-on-way | buildings | -974.5 | -979.2 | 459.5 | 4 | 4 | (unnamed) — steps 53644679 | building `building:666` crossing the way |
| 7 | water | terrain | -813.2 | 667.8 | 372.1 | 3 | 0 | (unnamed) — steps 956063203 | water |
| 8 | water | terrain | -566.8 | 950.9 | 372.2 | 3 | 0 | (unnamed) — footway 68906789 | water |
| 9 | ledge | terrain | -782.4 | -572.6 | 460.6 | 3 | 3 | (unnamed) — path 46532122 | step 1.34 m |
| 10 | wall-on-way | props | 165.6 | -796.4 | 508.3 | 3 | 3 | (unnamed) — footway 916821925 | wall `outline/1265082474/obelisk` crossing the way |
| 11 | wall-on-way | bridges | 79.5 | -705.5 | 489.3 | 3 | 3 | Ruelle du Flon — footway 298634583 | railing `chain/375289921` crossing the way |
| 12 | wall-on-way | bridges | -853.2 | -856.3 | 471.4 | 3 | 3 | (unnamed) — service 103040963 | railing `metro:m1` crossing the way |
| 13 | wall-on-way | buildings | 65.9 | -740.1 | 484.8 | 3 | 3 | (unnamed) — steps 375289899 | building `building:893` |
| 14 | ledge | terrain | -586.4 | -563.4 | 470.7 | 3 | 3 | (unnamed) — footway 45779956 | step 1.61 m |
| 15 | ledge | terrain | 234.2 | -526.3 | 501.2 | 3 | 3 | (unnamed) — footway 1148049227 | step 1.12 m |
| 16 | wall-on-way | bridges | -220.2 | -723.8 | 492.4 | 3 | 2 | Rue du Grand-Pont — primary 1288554698 | railing `outline/934480363` crossing the way |
| 17 | ledge | bridges | -252.9 | -767.5 | 484.7 | 3 | 2 | Passerelle Lucy-Dutoit — footway 44647283 | step 0.82 m (deck seam) |
| 18 | wall-on-way | buildings | 1072.1 | -152.5 | 484.6 | 3 | 2 | (unnamed) — service 48246286 | building `building:1618` crossing the way |
| 19 | wall-on-way | bridges | 409.9 | 123.5 | 443.1 | 3 | 2 | Chemin de Montolivet — residential 1243248405 | wall `chain/1266059880/abutment` crossing the way |
| 20 | ledge | terrain | -287 | -220.4 | 440.3 | 3 | 0 | Passage des Saugettes — residential 26367629 | step 3.05 m |
| 21 | fall-through | buildings | 468 | -616.3 | 509.4 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 22 | fall-through | buildings | 475 | -610.1 | 508.8 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 23 | fall-through | buildings | 476.9 | -601.2 | 506.5 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 24 | fall-through | buildings | 483.8 | -594.3 | 505.8 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 25 | fall-through | buildings | 486 | -585.8 | 504.5 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 26 | fall-through | buildings | 345.7 | -333.4 | 482.1 | 2 | 0 | (unnamed) — footway 48473261 | inside building `building:1361` |
| 27 | ledge | terrain | -354.7 | -837.6 | 480.5 | 2 | 2 | (unnamed) — footway 616879526 | step 1.78 m |
| 28 | ledge | terrain | -266.3 | -685.8 | 483.1 | 2 | 2 | (unnamed) — footway 864114861 | step 1.4 m |
| 29 | ledge | terrain | 21.2 | -1015.3 | 514.6 | 2 | 2 | (unnamed) — footway 110450763 | step 0.68 m |
| 30 | ledge | terrain | 222.5 | -731.4 | 500.0 | 2 | 2 | (unnamed) — steps 340412366 | step 0.69 m |

## Docks

61/63 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").

- gare-sud → st-francois: failed:timeout; blocked at #20 ledge (-287, -220.4) step 3.05 m
- musee-olympique → gare-sud: failed:timeout; blocked at ?

## In-game autopilot (`?robot=<seed>`)

Last check (`node tools/robot-browser.mjs --seconds 60`, http://127.0.0.1:5223/?robot=1): 358 m ridden in 60 s, 2 routes, 0 hops, 0 problems {}, 0 page errors, 59.9 fps. Screenshots: `autopilot-20s.png`, `autopilot-40s.png`, `autopilot-60s.png`. In the page: `window.__game.robot` → `{ stuck: [...], distance, time, summary(), clusters() }`.

## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
