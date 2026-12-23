# Robot cyclist — where riders get stuck

Generated 2026-12-23T02:31:15.229Z by `node tools/robot.mjs --help` in 21.6 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

Excluded ways: 16 of 16 listed (`reports/buildings-fix/exclude-ways.json`). Limits: a route gives up after 6 hops or 240 s; a failed target is tried 2× at most, and the next route teleports out of the failure spot.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 776.9 | 12072 | 151740 s | 515 | 234 | 6018/6021 ways (100.0 %), both directions 99.8 %, 302.5/302.7 km of way; 52 teleports to disconnected ways; 72 escapes after a failed route, 32 retries, 15 targets given up |
| explore | 43.2 | 104 | 7226 s | 27 | 12 | 24 rides × 240 s, seed 1, legs {"node":32,"square":44,"cut":28} |
| docks | 33.5 | 63 | 5495 s | 26 | 11 | 61/63 dock→dock rides arrived |

## Counts (168 actionable spots of 328 clusters, 613 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 78 |
| ledge | 69 |
| fall-through | 13 |
| water | 8 |
| unclimbable | 0 |
| stuck | 0 |

| suggested owner | spots |
|---|---:|
| buildings | 50 |
| roads | 0 |
| bridges | 36 |
| props | 11 |
| trees | 7 |
| docks | 0 |
| terrain | 64 |
| physics | 0 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | fall-through | buildings | 459.2 | -620.5 | 509.3 | 3 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 2 | ledge | terrain | 210.3 | -523.8 | 496.9 | 4 | 4 | (unnamed) — footway 1148049227 | step 0.66 m |
| 3 | wall-on-way | bridges | -853.8 | -856.3 | 471.4 | 4 | 4 | (unnamed) — service 103040963 | railing `metro:m1` crossing the way |
| 4 | water | terrain | -813.2 | 667.8 | 372.2 | 3 | 0 | (unnamed) — steps 956063203 | water |
| 5 | ledge | bridges | 172.3 | -806.1 | 509.0 | 3 | 3 | (unnamed) — footway 916821925 | step 0.63 m (deck seam) |
| 6 | wall-on-way | props | 165.6 | -796.4 | 508.8 | 3 | 3 | (unnamed) — footway 916821925 | wall `outline/1265082474/obelisk` crossing the way |
| 7 | ledge | terrain | 21.3 | -1015.6 | 514.4 | 3 | 3 | (unnamed) — footway 110450763 | step 0.68 m |
| 8 | wall-on-way | bridges | -261.6 | -739.7 | 480.1 | 3 | 3 | Passerelle Lucy-Dutoit — footway 44647283 | wall `chain/44647283/pier` crossing the way |
| 9 | wall-on-way | bridges | 79.5 | -705.3 | 489.7 | 3 | 3 | Ruelle du Flon — footway 298634583 | railing `chain/375289921` crossing the way |
| 10 | ledge | terrain | -782.8 | -571.8 | 460.3 | 3 | 3 | (unnamed) — path 46532124 | step 1.44 m |
| 11 | ledge | terrain | 234.2 | -526.3 | 501.2 | 3 | 3 | (unnamed) — footway 1148049227 | step 1.12 m |
| 12 | wall-on-way | bridges | -443.1 | -238.2 | 437.8 | 3 | 2 | (unnamed) — footway 1425301684 | railing `chain/1425301685` |
| 13 | wall-on-way | buildings | 1072.1 | -152.5 | 484.6 | 3 | 2 | (unnamed) — service 48246286 | building `building:1618` crossing the way |
| 14 | ledge | terrain | 69.3 | 96.5 | 440.7 | 3 | 2 | (unnamed) — path 53289878 | step 1.12 m |
| 15 | ledge | terrain | -287 | -220.4 | 440.3 | 3 | 0 | Passage des Saugettes — residential 26367629 | step 3.05 m |
| 16 | fall-through | buildings | 468 | -616.3 | 509.4 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 17 | fall-through | buildings | 475 | -610.1 | 508.8 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 18 | fall-through | buildings | 476.9 | -601.2 | 506.5 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 19 | fall-through | buildings | 483.8 | -594.3 | 505.8 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 20 | fall-through | buildings | 486 | -585.8 | 504.5 | 2 | 0 | (unnamed) — footway 360123306 | inside building `building:1012` |
| 21 | fall-through | buildings | 345.7 | -333.4 | 482.1 | 2 | 0 | (unnamed) — footway 48473261 | inside building `building:1361` |
| 22 | water | terrain | -566.7 | 950.9 | 372.2 | 2 | 0 | (unnamed) — footway 68906789 | water |
| 23 | wall-on-way | bridges | -253 | -770.7 | 491.7 | 2 | 2 | Passerelle Lucy-Dutoit — footway 44647283 | railing `outline/934480363` crossing the way |
| 24 | ledge | bridges | -254.1 | -767 | 484.7 | 2 | 2 | (unnamed) — footway 1068999150 | step 1.84 m (deck seam) |
| 25 | ledge | terrain | -354.6 | -837.9 | 480.5 | 2 | 2 | (unnamed) — footway 616879526 | step 1.78 m |
| 26 | ledge | terrain | -781.9 | -573.2 | 461.7 | 2 | 2 | (unnamed) — path 46532122 | step 0.72 m |
| 27 | ledge | terrain | 177.2 | -1249.9 | 525.1 | 2 | 2 | (unnamed) — steps 126785736 | step 0.73 m |
| 28 | ledge | terrain | -646.7 | -583.7 | 473.8 | 2 | 2 | (unnamed) — footway 1394931027 | step 0.9 m |
| 29 | wall-on-way | bridges | -638.3 | -953.9 | 490.2 | 2 | 2 | (unnamed) — footway 1492555160 | railing `chain/33819043` |
| 30 | ledge | terrain | -278.4 | -808.8 | 490.5 | 2 | 2 | (unnamed) — footway 1068999150 | step 0.9 m |

## Docks

61/63 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").

- gare-sud → st-francois: failed:timeout; blocked at #15 ledge (-287, -220.4) step 3.05 m
- musee-olympique → gare-sud: failed:timeout; blocked at ?

## In-game autopilot (`?robot=<seed>`)

Last check (`node tools/robot-browser.mjs --seconds 60`, http://127.0.0.1:5223/?robot=1): 358 m ridden in 60 s, 2 routes, 0 hops, 0 problems {}, 0 page errors, 59.9 fps. Screenshots: `autopilot-20s.png`, `autopilot-40s.png`, `autopilot-60s.png`. In the page: `window.__game.robot` → `{ stuck: [...], distance, time, summary(), clusters() }`.

## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
