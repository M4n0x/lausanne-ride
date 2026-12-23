# W15 walls: no more saw teeth in front of retaining walls

## The choice

Grid cells crossed by a wall are cut along the wall's face at load time, each side keeping its own ground level, and `getHeight` and the finest mesh read the same cut cells. I chose this over a finer grid or a new bake because it is the only one that gives a true vertical step at the face, and it needs no new data file, no terrain bake and hardly any triangles.

## How it works

- `src/world/walls/cut.js` finds the cells a wall crosses and cuts them 3 cm behind the face. Vertices beside a wall that the bake left at the wrong level (teeth in front, the trough behind) are first set to the level of their side.
- `Heightfield.load` does this once. `getHeight` reads a copy of the grid in which cut cells hold a NaN, so ordinary cells need no extra lookup.
- `src/world/terrain/geometry.js` draws cut cells at the finest level only. Coarser levels keep plain cells, with the corrected vertices.
- The slabs that covered the trough behind walls are gone from `src/world/walls/index.js` (one draw call fewer).
- Left alone: tunnel portals and barrels, stairwell guard walls. The fill behind a wall never rises above metro rails.

## Numbers

Before = the frozen W14 build or uncut data; after = this working tree.

| | Before | After | Budget |
|---|---|---|---|
| Wall with ground > 0.4 m above its foot | 3,294 of 25,712 m (12.8 %) | **703 of 25,736 m (2.7 %)** | – |
| Same, > 1 m | 1,523 m | **329 m** | – |
| Triangles per frame (street and static views) | – | −1.0 to −2.3 % | ≤ +2 % |
| Draw calls | – | 1–4 fewer | no more |
| `getHeight` along a ride | 7.9 ns | 7.6 ns (runs: −3 to +4 %) | ≤ +10 % |
| `getHeight` at random points of the map | 11.2 ns | 12.7 ns, **+13 %** (runs: +12 to +26 %) | ≤ +10 %, **missed** |
| Ready to play (medians of 3 fast loads, two rounds) | 2.21, 2.22 s | 2.34, 2.28 s, **about +0.1 s** | unchanged, **missed** |
| Data downloaded | 38.06 MB | 38.07 MB | – |
| Robot `--quick`: spots to fix | 69 | 63 | ≤ 69 |
| Robot: stuck / fall-through | 0 / 0 | 0 / 0 | 0 / 0 |

Inside the robot's total, "ledge" went from 44 to 35 but "wall on way" from 19 to 22. I did not look into those three.

The computer was shared during the timings. The render benchmark was run before the last change (the metro rail limit). It covers street and static views, not the flyover or the riding sessions.

Reproduce: `node tools/wall-teeth.mjs` (add `--raw` for uncut data), `bench-height.mjs`, `check-moved.mjs`.

**What the metric leaves out**, before and after alike: roads level with their own centre line, points off the map or inside buildings, ground held up by a second, lower wall, and walls wholly under ground.

**Ground that moved:** 13,241 grid points, and paths or roads at 92 places by more than 0.3 m. I checked five of them, up to 9.6 m: at four, ground that spiked up a wall's face is now flat up to it; the fifth, (-1256.9, -591.4), lies past the map's edge. No bridge end moved; five portals moved by −1.0 to +0.7 m.

**Tests:** `npm test` passes (365 of 365) and the console check finds no errors. New tests: two in `test/walls.test.js` (the teeth stay under 3.2 % of wall length, those over 1 m under 1.6 %, none on the Place de l'Europe wall; and a real step at that wall's face), one in `test/terrain.test.js` (the mesh and `getHeight` agree in cut cells).

## Pictures

Left before, right after.

- `sheet-1.jpg`: Place de l'Europe, Chemin de Villard, Avenue de Savoie, Derrière-Bourg, Montbenon
- `sheet-2.jpg`: Vigie, Grand-Pont, walls 1196, 254, 1187, 385, 6
- `sheet-3.jpg`: the messy ones: walls 704, 551, 110, one open stair, one portal

I also looked at 5 portals, the Délices and Grancy metro mouths, 4 open stairs, 2 station entrances and 2 bridge ends. They look the same or cleaner.

## What is left

Ten worst places:

| Place | Wall | Ground above foot |
|---|---|---|
| (-909, -1132.9) | 551 | 18.0 m |
| (178.8, -1266.6) | 1344 | 6.9 m |
| (-1215.9, -656.3) | 110 | 5.9 m |
| (36.8, -1046.8) | 1196 | 5.5 m |
| (417.2, -1227.4) | 704 | 5.4 m |
| (-667.6, -593.2) | 895 | 5.05 m |
| (208.8, -524.5) | 382 | 4.35 m |
| (-1185.3, -627.1) | 793 | 4.3 m |
| (730.6, -680) | 407 | 4.2 m |
| (488.1, -1216.4) | 710 | 4.0 m |

Those I inspected come from the wall data: walls that end mid-slope, double back, stand 2 m from a facing wall, or whose foot jumps. I did not inspect all ten.

- **Chemin de Villard:** the wall itself is clean, but the big stone wedges next to it remain. The data has no wall there.
- **Steep steps past the end of a wall** still show, now as a stone-coloured edge (Avenue de Savoie, left end).
- **Wall 704:** still messy, with a square notch in the grass in front of it.
- **Open stair 86033697:** one tooth remains where no wall runs.

## Notes for other owners

- **Ground shader:** steep faces next to walls still get green streaks (Chemin de Villard, Derrière-Bourg, wall 254). A steep face should be stone all the way.
- **Grass:** its shader reads the plain height grid, not the cuts. I saw no floating grass in the pictures but did not check it specifically.
- **Metro:** m1 track is newly under ground, by up to 0.6 m, at (-1212.5, -863.6), (-1062.9, -862) and (-1247.7, -865.2). In the pictures the track shows again at (-1247, -865), where grass covered it before. Around (-1213, -864) it is still messy.
- **Wall data (`pipeline/walls`):** the foot of wall 895 jumps 10 m within 1 m; walls 551 and 591 face each other 2 m apart; some walls double back; walls are missing at Chemin de Villard. The backfill depth `b` now only limits how far the ground behind is filled.
- **Terrain bake:** the trough stage 12 digs behind walls is no longer needed. It does no harm.
