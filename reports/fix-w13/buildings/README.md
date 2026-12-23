# Round 6 (w13): buildings

Build `/tmp/fix6-buildings`, port 4303 (the server is stopped).

The pipeline ran as `build.py` → `encode.mjs` → `keep-colliders.mjs /tmp/fix6-buildings-bak`, which restores the shipped colliders, then the new `collider_patch.py`.

- Before shots are in `before/`, after shots in `after/`.
- The view files are `v-find.json` (the inspectors' views, from `findviews.py`), `v-robot.json` and `v-after.json`.
- The robot runs are `robot-1` (before), `robot-2` (cuts only) and `robot-3` (final).

## Changes

1. **`pipeline/buildings/collider_patch.py` + `collider_patches.json` (new).** These make surgical edits to the shipped collider set.
   - Why: the shipped rings come from a round-4 backup that `build.py` no longer reproduces (see the round-5 README), so spot fixes edit that set directly. Every other ring stays byte-identical.
   - A `cut` patch removes a corridor along a road way: the centreline ± `half`, limited to `radius` around the robot spot. The resulting pieces are split into simple rings, and the building id is kept.
   - It is idempotent: a second run cuts 0 m². The `drop` op is there for option (a) but unused, see below.
   - It updates `meta.colliderRings`, `footprints.bytes` and `totalBytes`.
   - **Run it after every `keep-colliders` restore.**
   - Patches: 973, 767, 1361 and 1012 (table below). Rings: 3,787 → 3,789, with 4 rings changed and 2 tiny pieces split off.
2. **`build.py`, roof-wing posts for big canopy wings.** Round 5 gave posts only to wings of 12–200 m², because bigger wings were taken as footprint mismatches.
   - A wing of 200–600 m² now also gets posts when two conditions hold:
     - no wall taller than 1 m stands inside it;
     - its median clearance is at most 8 m.
   - The clearance limit keeps out 653's six wings, 14 m up, which are the known mismatch.
   - 6 wings qualify, including gare-w12-02 (1380).
   - Stats: `wing_posts_big` = 6, `wing_posts` 384.
3. **`test/buildings.test.js`:** a new test checks that every `cut` patch is in the shipped file, i.e. no ring of that building covers the way near the spot.

## Robot: building `wall-on-way` 10 → 5, nothing new

| rank (w12) | building / way | result | note |
|---|---|---|---|
| 43 | 973 / 44647283 Passerelle Lucy-Dutoit | **fixed** | A 0.3 m sliver of the Parking Saint-François ring was left across the bridge deck. Cut ±1.5 m (4.7 m²). `after/r43-*` looks unchanged, as expected. |
| 45 | 767 / 916821899 sidewalk | **fixed** | The sidewalk centreline ran 0.37 m from the building corner. Cut ±1.0 m (0.7 m²). The rider may brush the corner visually by about 0.3 m. |
| 47 | 1361 / 48473271 | **fixed** | The footway ends on the building corner. Cut ±1.2 m (1.9 m²). |
| 49 | 1012 / 360123305 Mon-Repos roof park | **fixed** | The footway clipped the tip of a stepped ring. Cut ±1.0 m (0.7 m²). In `after/r49-chase.png` the rider stands on the path, where before it faced the tan wall. |
| 21 | 901 / 871158718 | **gone in robot-3** | 901 is a hero id and the main blocker was a railing (3 of 4 detections). Not touched. |
| 42 | 686 / 46895346 | **not fixed: door stub** | The way's last 2.6 m run into the façade, ending at a door. I tried a cut and reverted it. **For the robot exclude list.** |
| 46 | 1424 / 1330250780 | **not mine** | The rider first stalls on a terrain ledge at (264.4, −258.4), then drifts 1.7 m sideways into the façade. The way's centreline is 2 m from the ring. **For terrain.** |
| 50 | 2758 (now reported as 17) / 1178132385 | **not fixed** | A layer-1 footway passes under OSM part 647681513 (`building:min_level=4`). At the entrance the roof is 1.3 m above the path and the terrain drops 4 m in 5 m. A collider cut would only turn the stall into a ledge. **For roads/terrain** (steps?). |
| 62 | 2753 / 1554168053 Le Lacustre | **not fixed** | The footway (`bicycle=dismount`) starts at the restaurant door and crosses the whole building, 18.7 m indoors. **For the robot exclude list.** |
| 86 | hero-gare:station / 1006309927 | **for hero-gare** | — |

- **Robot totals:**
  - robot-1: 91 actionable, 10 of them buildings.
  - robot-3: 64 actionable, 5 buildings. The other owners' changes landed in the same window.
  - The one new fall-through (rank 16, at 21.3 / −1015.3) is owned by bridges.
- **Option (a)** (drop leftover collider islands with their drawn triangles, stfrancois-w12-04's 8 m² box in 1012): **not done.** `collider_patch.py` now has a `drop` op for the ring side. The render side still needs a matching triangle filter in `build.py`, and I ran out of time.

## Findings

| id | result | images | note |
|---|---|---|---|
| gare-w12-02 | **fixed** | `before/gare-w12-02--cu15-p075-canopy-wide.png` → `after/…`, `before/gare-w12-02--p075-avenue-de-la-gare-right.png` → `after/…`, `*/gare-w12-02-under.png` | The curved slab is a 229 m² roof wing of 1380 (footprint centroid 116 m away), 12 m outside its footprint and 3.8 m up. It was over the 200 m² post limit. It now stands on posts (change 2). |
| gare-w12-04 | **not fixed: terrain** | `before/gare-w12-04--*.png` | The slatted canopy and the spikes are unchanged. The spikes are terrain (as in round 5). |
| oldtown-w12-08 | **not a geometry fault: for façade** | `before/oldtown-w12-08--*.png`, source `reports/visual-qa/w12/oldtown/w11-04b-rue-de-la-tour.png` | The "slabs" are the eaves of 583 and 635. Every roof vertex is within 0.85 m of the footprint (p90 0.25 m), which is normal old-town eave depth. They read as huge cream ceilings because the camera is right under them and the soffit tone is bright. Fix: darker soffit shading (sent to shopfronts/façade in round 5 too). |
| stfrancois-w12-03 | **not reproduced** | `before/stfrancois-w12-03--*.png` | From the inspector's view at (−159, −708) there is no slab over the Rue Centrale retaining wall any more. |
| stfrancois-w12-08 | **improved (round 5)** | `before/stfrancois-w12-08--v-stfrancois-w11-06.png` | The white slab at the pink corner building is now a canopy on a post. |
| slopes-w12-17 | **improved (round 5)** | `before/slopes-w12-17--v-slopes-w11-06-eglise.png` | The thin strip on Avenue de l'Église-Anglaise now stands on two posts. |
| flon-w12-11, stfrancois-w12-11, oldtown-w12-04, slopes-w12-07, oldtown-w12-22, stfrancois-w12-17, slopes-w12-29 | **not done** | `before/<id>--*.png` | Shot only, out of time. flon-w12-11 (Allée Ernest-Ansermet into the Montbenon box) is the most visible. The robot does not flag it, so the way is probably excluded. |
| From the façade fixer: ouchy-w12-09, slopes-w12-16, oldtown-w12-10 (windowless "oldstone") | **not done** | — | The suggested rule (`K_STONE` only for churches, chapels, the cathedral and towers; other historic buildings get `K_WALL_WIN` + `F_STONE`) changes `prepare()` styles for every historic building. It needs a full rebuild (7 min) and a regression pass over heroes and landmarks, and I had no time left. |
| From the façade fixer: oldtown-w12-09 (783, short polygon walls) and oldtown-w12-30 (party-wall seam, 165 / −884) | **not done** | — | Out of time. |

## Tests

`CI=true npm test`: **349 / 351 pass.**

The two failures are roads tests, on data the roads fixer is editing right now:
- `roads.test.js:151` "render geometry fits the budget" (triangles 681,901);
- `roads.test.js:197` "through-tunnels…" ("Barre ribbons drawn").

All `buildings*` tests pass, including the new collider-patch test and the 500 solid probes.

## Budget

- **Building triangles:** 586,088 (HEAD) → 586,418 (+330, +0.06%). That's the wing posts, plus the re-snap to the current terrain.
- **Draw calls:** unchanged (100 chunks, same materials). Building ids are unchanged: 2,754 buildings and identical `notable` id lists.
- **Runtime:** no runtime code changed, so there are no per-frame allocations.
- **Colliders:** 3,787 → 3,789 rings (4 rings edited). `roofways.json` is byte-identical, and so is `shopfronts.bin.gz` (not rebuilt).

## For other owners

- **For the robot / exclude list (`reports/buildings-fix/exclude-ways.json`, not in my files):**
  - 46895346, a door stub into 686;
  - 1554168053, a path through the Le Lacustre restaurant.
- **For terrain:**
  - robot w12 rank 46 / robot-3 rank 31: a ledge at (264.4, −258.4) on footway 1330250780 pushes the rider into 1424;
  - gare-w12-04: spikes through the Mornex canopy.
- **For roads/terrain:** 1178132385, a layer-1 footway into 2758's under-building passage with a 4 m drop and 1.3 m headroom at the entrance. Probably steps.
- **For façade:** oldtown-w12-08. Normal eaves read as slabs because the soffits are bright.
- **For hero-gare:** robot rank 86 (station / 1006309927).

## Tools in this folder

- `rcoll.py`: ways vs shipped rings per cluster.
- `plotr.py`: ring and way plots (`plot-r*.png`).
- `probe.mjs`: vertical ray hits at x,z.
- `sheet.py` (from round 5): contact sheets (`*-ba.jpg`).
