# Robot cyclist — where riders get stuck

Generated 2026-12-25T19:46:20.630Z by `node tools/robot.mjs` in 20.8 s wall time. Re-run it after fixing things; it is deterministic for a given seed.

The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.

Excluded ways: 43 of 79 listed (`reports/buildings-fix/exclude-ways.json`); not in roads.json: 956209884, 956209885, 956209888, 956209890, 956209887, 956209889, 744363587, 744363588, 744363592, 744363593, 744363595, 744363600, 744363601, 744363602, 744363608, 744363609, 744363611, 956197553, 956197554, 956197568, 956209880, 956209881, 744363591, 744363599, 744363605, 744363610, 956197550, 956197559, 956197565, 956197566, 956197567, 956197569, 956209882, 956209883, 1554168053, 1178132385. Limits: a route gives up after 6 hops or 240 s; a failed target is tried 2× at most, and the next route teleports out of the failure spot.

## Runs

| run | km ridden | routes | sim time | stalls | hops past blockers | notes |
|---|---:|---:|---:|---:|---:|---|
| roads | 732.3 | 12041 | 162013 s | 228 | 78 | 6016/6017 ways (100.0 %), both directions 99.8 %, 303.6/303.6 km of way; 69 teleports to disconnected ways; 30 escapes after a failed route, 8 retries, 6 targets given up |
| explore | 40.9 | 92 | 6844 s | 9 | 4 | 24 rides × 240 s, seed 1, legs {"node":25,"square":45,"cut":22} |
| docks | 30.7 | 63 | 5152 s | 2 | 1 | 63/63 dock→dock rides arrived |

## Counts (85 actionable spots of 147 clusters, 245 detections)

Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.

| category | spots |
|---|---:|
| wall-on-way | 52 |
| ledge | 30 |
| fall-through | 1 |
| water | 1 |
| unclimbable | 1 |
| stuck | 0 |

| suggested owner | spots |
|---|---:|
| buildings | 16 |
| roads | 0 |
| bridges | 8 |
| props | 27 |
| trees | 2 |
| docks | 0 |
| terrain | 32 |
| physics | 0 |

## Top 30

Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).

| # | category | owner | x | z | y | routes | hard | way | blocker |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | wall-on-way | props | -448.8 | 208.5 | 412.1 | 4 | 4 | (unnamed) — footway 1086906102 | wall `metro:stairwell` crossing the way |
| 2 | wall-on-way | props | 27.8 | -916 | 511.5 | 3 | 3 | Escaliers du Marché — steps 302056840 | wall `stairs:302056840` |
| 3 | wall-on-way | props | -119.6 | -936 | 491.1 | 3 | 3 | (unnamed) — steps 977422046 | wall `walls:osm` crossing the way |
| 4 | wall-on-way | props | 493.6 | -721.6 | 528.8 | 3 | 3 | Passage Vincent-Perdonnet — living_street 46788218 | prop `park` crossing the way |
| 5 | wall-on-way | buildings | -383.3 | -1035.9 | 501.5 | 3 | 3 | (unnamed) — footway 45781018 | building `building:635` |
| 6 | wall-on-way | props | 1222.5 | -810.9 | 546.9 | 3 | 2 | (unnamed) — steps 614200357 | wall `stairs:614200357` |
| 7 | wall-on-way | buildings | 9.5 | 656.5 | 393.4 | 3 | 0 | (unnamed) — footway 1202852492 | building `hero-lakeside:museum:stele` |
| 8 | water | terrain | 1177.9 | 985.6 | 372.7 | 2 | 0 | Sentier des Rives du Lac — footway 34642910 | water |
| 9 | ledge | terrain | 1171.2 | -158 | 482.1 | 2 | 2 | (unnamed) — footway 1223205808 | step 1.19 m |
| 10 | wall-on-way | props | -662.6 | -1089.2 | 493.9 | 2 | 2 | (unnamed) — footway 1154848150 | wall `stairs:653899522/end` crossing the way |
| 11 | wall-on-way | buildings | -1196.4 | -1337.9 | 484.1 | 2 | 2 | (unnamed) — footway 1358627125 | building `building:3009` crossing the way |
| 12 | wall-on-way | props | -447.1 | 188.3 | 412.7 | 2 | 2 | (unnamed) — footway 47985639 | wall `metro:stairwell` |
| 13 | ledge | terrain | -850.5 | 94 | 413.2 | 2 | 2 | (unnamed) — steps 293029089 | step 0.64 m |
| 14 | wall-on-way | props | -227.9 | 526.9 | 405.1 | 2 | 2 | (unnamed) — steps 344986268 | wall `stairs:344986268` |
| 15 | ledge | terrain | -132.6 | -920.8 | 488.5 | 2 | 2 | (unnamed) — steps 977422051 | step 0.87 m |
| 16 | wall-on-way | props | 56.3 | -713.9 | 486.7 | 2 | 2 | (unnamed) — steps 293267941 | wall `stairs:293267941` |
| 17 | wall-on-way | buildings | 63.6 | -741.4 | 484.6 | 2 | 2 | (unnamed) — footway 375289923 | building `building:893` crossing the way |
| 18 | ledge | terrain | 223.7 | -1103.6 | 518.0 | 2 | 2 | (unnamed) — footway 1350691611 | step 0.61 m (steep DTM wall) |
| 19 | wall-on-way | props | 608.8 | -1238.9 | 575.5 | 2 | 2 | (unnamed) — service 36846935 | wall `walls:osm` crossing the way |
| 20 | ledge | terrain | 821.6 | -1432.6 | 591.2 | 2 | 2 | (unnamed) — steps 342973276 | step 0.74 m |
| 21 | wall-on-way | bridges | 996.3 | -289.6 | 513.7 | 2 | 2 | (unnamed) — steps 1223205786 | railing `stairs:1223205786` |
| 22 | wall-on-way | props | -511.1 | 500.1 | 396.3 | 2 | 1 | (unnamed) — footway 1022833584 | prop `metro:totem` |
| 23 | wall-on-way | props | 228.3 | -1094.1 | 515.0 | 2 | 1 | (unnamed) — path 1318050567 | wall `stairs:1350691610` |
| 24 | ledge | terrain | -405.1 | 1.9 | 416.9 | 2 | 1 | (unnamed) — footway 1209093170 | step 1.65 m |
| 25 | wall-on-way | buildings | -95.3 | -1285 | 537.4 | 2 | 0 | (unnamed) — footway 61283027 | building `building:3016` |
| 26 | fall-through | bridges | -465.9 | 214.3 | 410.5 | 1 | 0 | (unnamed) — footway 340172453 | y jump -2.57 m |
| 27 | ledge | terrain | -159.5 | -409.8 | 463.6 | 1 | 1 | (unnamed) — steps 251218705 | step 0.76 m |
| 28 | ledge | terrain | 406.5 | -23.9 | 473.7 | 1 | 1 | (unnamed) — steps 1181993582 | step 0.81 m |
| 29 | ledge | terrain | -128 | -1067.9 | 502.6 | 1 | 1 | (unnamed) — footway 916821918 | step 2.43 m |
| 30 | ledge | terrain | -736.1 | -996.2 | 478.1 | 1 | 1 | Escaliers de Bel-Air — steps 824827080 | step 0.87 m |

## Docks

63/63 dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").


## In-game autopilot (`?robot=<seed>`)

Last check (`node tools/robot-browser.mjs --seconds 60`, http://127.0.0.1:5223/?robot=1): 358 m ridden in 60 s, 2 routes, 0 hops, 0 problems {}, 0 page errors, 59.9 fps. Screenshots: `autopilot-20s.png`, `autopilot-40s.png`, `autopilot-60s.png`. In the page: `window.__game.robot` → `{ stuck: [...], distance, time, summary(), clusters() }`.

## Files

- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.
- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.
- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).
