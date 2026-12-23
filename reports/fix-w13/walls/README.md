# Round 6: walls

Shots: `/tmp/fix6-walls` on port 4301, 1600×900 (`views.json`) and 1200×675 close-ups (`views-close.json`).
- `before/` is the shipped round-5 data, before any bake of mine.
- `after/` is my final bake (bake 4).

## What changed

1. **Bakes are back in sync. This is the main wedge fix.**
   - The shipped data mixed a 10:07 `height.bin` with a 09:42 `walls.json.gz`. The 10:07 bake ran corridors without
     `walls/build.py --heights` afterwards.
   - Wedges measured on that data were drop 4.5 %, bank 1.86 % and osm 3.07 %.
   - I re-ran the full order under the lock: walls, corridors, walls `--heights`, quays, landmarks.

   | kind | front peaks > 0.3 m, before (`steps-0.json`) | after (`steps-4.json`) |
   |---|---|---|
   | drop | 4.50 % | 3.85 % |
   | bank | 1.86 % | 0.79 % |
   | osm | 3.07 % | 2.77 % |

   - Bank and osm are back to round-5 levels or better. Drop is 3.85 % against round 5's 3.6 %, because there are 48
     more drop walls (the edge walls).
   - **For ground:** any bake that runs `condition_corridors.py` should be followed by
     `.venv/bin/python pipeline/walls/build.py --heights`. Without it, the wall tops and feet go stale against
     stage 12, and the wedges come back.
2. **Edge walls** (`pipeline/walls/build.py`, `edge_walls()`, 48 walls, about 500 m).
   - Where a drop wall's verge line lands on a lower way beside the upper one, the parapet now stands at the edge
     between the two ways' edges.
   - When the two ways' bands touch, it stands on their shared edge.
   - The parapet top is read from the upper way's level (records carry `e: 1`).
   - `EDGE_SKIP` has two boxes, near (−905, −1070) and (−905, −1205), where the robot rode into them.
3. **Façade rule.** I tried keeping drop walls in front of façades whose top is not flush with the rim, for the
   Montbenon slot (flon-w12-09). It brought back 71 drop walls, most of them hugging building faces, so I
   **reverted** it. `near_facade()` keeps an unused `lvl` parameter and the façade tops are loaded, ready for a
   narrower rule.

## Per item

| item | status | images / note |
|---|---|---|
| flon-w12-05, Place de l'Europe zigzag | **not fixed** | `before/europe-high.png` → `after/europe-high.png`, `before/eu-ramp.png` → `after/eu-ramp.png`. The sawtooth is terrain: grid vertices alternate between the riding cores of Rue du Grand-Pont with its sidewalk 1068999150 (492 m) and Route Hélène-Monastier (487 m), whose bands touch. Stage 12 never moves riding cells, and a wall can't hide triangles that cross it on a 2 m grid. Edge walls now stand along the south stretch, (−279, −808) to (−300, −834), and at (−268, −792). The north stretch is unchanged. In `eu-ramp` the bank reads as larger stepped blocks, which is neither clearly better nor worse. See "for ground". |
| gare-w12-15, Derrière-Bourg | **improved (partly)** | An edge parapet now runs from (255, −527) to (270, −530) between the upper promenade and the lower footway 338130539. At the inspector's pose (252, −528) the wedge on the left is unchanged: `before/db-p030.png` → `after/db-p030.png`. West of x = 255 no edge wall is generated. Either the verge test passes there, or the junction discs of footway 1148049230 and steps 329763646 block it. Not finished. |
| flon-w12-09, Montbenon | **not fixed** | The parapet along footway 45779956 (−616, −573) → (−571, −558) is suppressed by the façade rule (façade tops 483.8 m, path 474 m, a 2–3 m slot down to 466.7 m). The relaxed rule was too broad, so I reverted it (above). The "obelisk" is not a wall of mine. `after/montbenon-p148.png`, `after/montbenon-high.png` |
| Mon-Repos roof-park edge | **not touched** | Nothing arrived in `reports/fix-w13/ground/for-walls.md`, so there is no ground decision to match. The robot's Mon-Repos ledges (around (500, −560) and (435, −605)) are gone in my later robot runs, probably from the ground fixer's stage-16 code, which my bakes picked up. `after/monrepos-high.png` |
| Wall wedges (drop 3.6 %, bank 0.8 %, OSM 2.6 %) | **improved** | Point 1 above. `after/ouchy-p027-right.png`, `after/slopes-p066.png` |
| Robot `props` wall-on-way (3) | **not mine** | (165.9, −795.9) is `outline/1265082474/obelisk`, a Pont Bessières obelisk in `src/world/roads/colliders.js` (for bridges). (−846, −859.9) is `metro:m1`, in `src/world/metro/colliders.js` (for metro). (−504.5, 445.6) is a `props` collider on Promenade de la Ficelle (for props). This last one no longer shows in my final robot run. |

**Worse:** at `after/ouchy-p027-right.png`, the paving in front of the wall foot is humped higher than in the before
shot. The wall data there is unchanged. The likely cause is terrain stage changes that were in the tree during my
bakes, but I haven't confirmed it.

## Robot (`--quick`)

| run | actionable | wall-on-way | ledge | `walls:` blockers |
|---|---|---|---|---|
| robot-0 (before) | 91 | 25 | 60 | 0 |
| robot-4 (final) | 61 | 18 | 36 | 0 |

- Neither `wall-on-way` nor `ledge` rose.
- Some of the drop comes from other fixers' code that was in the tree during my bakes (Mon-Repos, for example).
- The edge walls removed ledges at (−262, −790) and (−900, −1070).

## Tests

- `CI=true node --test test/walls.test.js test/terrain-corridor*.test.js test/landmarks*.test.js`: 15/15 pass.
- `CI=true npm test`: 348/351. The 3 failures are outside walls:
  - roads `render geometry fits the budget` (681,901 triangles);
  - tunnels `through-tunnels run on the grade between their portals` (Barre ribbons);
  - traffic `placement: parked cars` (kerb, around (−562, 640)).
- In an earlier run, `walls: no wall point on a rideable way surface` failed on my edge walls. It is fixed: shared-edge
  points may no longer stand inside either way's band.

## Budget

- Walls: 1,282 → 1,329 (drop 674 → 722).
- Wall mesh: 84,186 → 86,114 triangles (+2.3 %). Draw calls are unchanged.
- `walls.json.gz`: 67.8 KB → 69.8 KB.
- No runtime code changed and there are no per-frame allocations.

## For other owners

- **Ground (`condition_corridors.py`):**
  - Run `walls/build.py --heights` after every corridors bake (point 1).
  - Place de l'Europe: stage 12's `RW_RIDE_OK` box already covers (−318, −858) to (−262, −785). Extending it north
    to about z −765 would let stage 12 step the riding vertices along the new edge walls there.
  - A general version would help more: within 1 m of an `e: 1` wall, put each riding vertex at its own side's level.
    That would remove the sawtooth where two ways at different levels share grid points.
- **Bridges:** the Bessières obelisk collider sits across footway 1086374543 at (166, −796).
- **Metro:** the `metro:m1` collider sits across footway 584711583 at (−846, −860).

## Files changed

- `pipeline/walls/build.py`:
  - `edge_walls()`, `EDGE_GAP`, `EDGE_SKIP`;
  - edge-wall parapet heights in `heights()`;
  - `near_facade(lvl=)`, with façade tops loaded but unused.
- Data from bake 4 (taken and released under the lock): `public/data/walls/walls.json.gz`, plus the terrain, quays
  and landmarks outputs of the full order.

# Part 2: barrels (handed over from tunnels)

Views: `views-ouchy.json`, 1200×675. The `before-ouchy/` shots are of bake 4. The `after-ouchy/` shots are of bake 5
plus the `index.js` change.

| item | status | images / note |
|---|---|---|
| Avenue d'Ouchy: fence, box and slabs through the barrel ceiling | **fixed** | `before-ouchy/ouchy-in-north.png` → `after-ouchy/ouchy-in-north.png`. Coping slabs, chain-link and the box are gone. Two white diagonals remain at the left wall's joints, probably railway stays or fence braces from the surface. |
| Ouchy: daylight slit in the east side wall near the north mouth (found here) | **fixed** | `before-ouchy/gap-b.png` → `after-ouchy/gap-b.png`, and `before-ouchy/ouchy-in-south.png` → `after-ouchy/ouchy-in-south.png`. Barrel slices are straight per segment, so the outer side of each bend left a wedge open, with daylight and the building behind showing through. |
| Street over the tunnel | unchanged | `after-ouchy/ouchy-top.png`: tracks and ballast are intact, with no hole into the barrel. |

## Changes

1. **Ceiling under thin cover** (`pipeline/walls/build.py`, `heights()`, barrel branch).
   - More than 3 m from either mouth (`BARREL_END_KEEP`), the ceiling stays at least 1.0 m (`BARREL_COVER`) below the
     ground.
   - It never comes lower than 3.6 m (`BARREL_MIN_CLEAR`) above the floor.
   - The ends are untouched, so the headwall openings and lintels still match.
   - It applies in both the build and the `--heights` pass.
   - Ouchy's inner ceiling points drop by 0.8, 0.7, 0.5 and 0.3 m. Clearance goes from 4.46 m to 3.6–4.4 m.
   - Fraisse (two points) and Barre (cover ≥ 0.6 m inside, one inner point within 3 m of its mouth) are unchanged.
2. **Bend overlap** (`src/world/walls/index.js`, `barrel()`).
   - Floor, side walls and ceiling run 0.6 m (`BEND_OV`) past each inner joint, which closes the outer-bend wedges.
   - Triangle count is unchanged. Colliders are unchanged: the tunnel axis, floor and ceiling come from the same points.

## Checks

- Bake 5 ran the full order under the lock, taken and released by me.
- `node --test test/tunnel.test.js test/walls.test.js`: 7/7 pass.
- `CI=true npm test`: 350/352. The 2 failures are outside walls:
  - `through-tunnels run on the grade between their portals` is in `test/roads.test.js` ("Barre ribbons drawn"). It
    also failed before this part.
  - Traffic `parked cars` (kerb).
