# Round 5 (w12) — metro

Shots: `before/`, `after/` (static build `/tmp/fix5-metro` on port 4314; views in `views.json` / `views-probe.json`).

## gare-w12-01 — improved (metro side done; needs props + terrain to finish)
- **What the block is.** The 1.5 m stone block is the **props** layer, not metro:
  - Hiding `layer:props` removes it; hiding `layer:metro` does not (`before/gare-w12-01-nometro.png`, `before/gare-w12-01-noprops.png`).
  - It is OSM `barrier=wall` way 862089270, drawn as a solid wall.
  - The buildings agent's ray probably passed through the props mesh (my rays don't hit it either) and hit the metro portal behind it.
- **What it stands for.** OSM puts an **open stairwell** down to the m2 there. The wall is its U-shaped parapet around steps way 315754583
  (26 steps, level 0 → −1, onto the m2 platform under the square); the elevator node 11363567202 is next to it.
- **What I built** (`stairwell()` in `src/world/metro/structures.js`, data in `public/data/metro/metro.json` → `stairwells`):
  - a concrete upstand with a glass balustrade, steel posts and a handrail on three sides, the top end left open;
  - 18 steps down 2.9 m, with lined side walls;
  - at the bottom, a lit opening going on under the square, with the "m2 Lausanne-Gare" band above it;
  - an "m" totem at the open end.
- **Colliders** close all four sides (wall on three, railing across the open end), so the bike can't ride down the stairs. A test checks both approaches.
- **After:**
  - `after/gare-w12-01.png`: the props wall still overlaps my geometry until props drops it.
  - `after/gare-w12-01-propswall-hidden.png`: the intended look with props hidden.
  - `after/stairwell-top.png`: seen from above.
- **Still open:** until terrain carves the pit, the steps are under the plaza surface and the inside of the stairwell reads as flat paving.

## gare-w12-19 — not done
- The tl bus shelters and stop totems along the north bus bays are street furniture for **props** (`shelters`, `stops`), not metro.

## Tests
- `node --test test/metro.test.js`: 7/7. The structures and colliders tests now cover the stairwell.
- `npm test`: 337/338. The one failure is `roads.json: schema` (roads), not metro.

## Budget
- Draw calls unchanged.
- About +200 static triangles and 4 collider walls.

## For other owners
- **props:** drop `barrier=wall` way 862089270 (the parapet is now drawn by metro). Generically, skip walls listed in `metro.json` `stairwells[].osm`.
  - Also gare-w12-19: tl shelters and stop totems on the north bus bays.
- **terrain:** carve the Lausanne-Gare stairwell pit from `metro.json` `stairwells[0]`: plaza y 448.75, drop 2.9 m, length 7.67 m.
  - Inner rectangle (x, z): (−350.88, −370.39), (−343.38, −368.79), (−344.12, −365.31), (−351.62, −366.91). The first and last corners are the open top end.
  - Ground = y − 2.9 · clamp((u − 0.3) / 6.77, 0, 1) − 0.3, where u is the distance from the open end along the axis.
  - The cells under the far end may drop to y − 3.2; the end wall hides the step.
- **people:** keep pedestrians out of the stairwell rectangle above. One walked across it in `after/stairwell-top.png`.
