# Round 6: ground (terrain steps on ways)

Owner: ground. Files changed:
- `pipeline/terrain/condition_corridors.py`
- `pipeline/terrain/surface_polish.py` (new `quay_shore`)
- `src/world/water/quays.js` (ouchy-w13-01, delegated)

Data: `public/data/terrain/*`, re-baked in order: corridors → `build_quays.py` → `landmarks/build.py`, then `build_roads.py --bridges-only` (asked for by the bridges item). All bakes ran under `/tmp/terrain-pipeline.lock`.

## Result

Robot `--quick` runs: `robot-0` was the start, `robot-5` is the final data.

| | robot-0 (start) | robot-5 (final) |
|---|---|---|
| actionable ledges | **60** | **41** |
| wall-on-way | 25 | 18 |
| water | 6 | 6 |
| fall-through | 0 | 0 |
| stuck | 0 | 0 |
| unclimbable | – | 1 |

- `wall-on-way`, `fall-through` and `stuck` did not rise.
- 25 ledges are gone. The cluster diff is in `robot-diff-0-5.txt`.
- With the roof-park band on (`CC_RP_BAND=1`, robot-3/4) ledges drop to **33**. It is off, see Mon-Repos below.
- Corridor report: samples off the way profile by more than 0.6 m dropped from 1773 to **268** (round 5 final: 400). Those off by more than 0.3 m dropped from 6089 to 745 (round 5: 1225).

New clusters in robot-5. I attributed each with `tools/attrib.py`, which replays the stage snapshots per cluster. None comes from a corridor stage I changed:
- 128555678 / 706343955 around (−253, −659), Escaliers du Grand-Pont area: set at splat, multi-level.
- 921511858 at (−1196, −640) and 29876267 Chemin de Montmeillan (373.6, −1481): terrain identical to HEAD at the spot. The robot route shifted because roads, walls and footprints changed under the run.
- 1307019509 steps (Ruelle du Grand-Pont), bridges ledge 53636731: set at splat or by bridges.
- Water 32851947 at (−957.6, 831.9): lateral drift into a lake-mask notch. Path heights are unchanged.
- Unclimbable 916821925 at (42.2, −850.8): grade 0.31 from the DTM.

## Causes and fixes

1. **Stage 12, retaining walls: riding trenches.** Riding cells within 2.9 m of a wall's low side were dropped to the wall foot. That dug 1–2 m trenches along footways that run beside a wall.
   - This caused 18 of the 60 ledges, including:
     - Calvaire 126788525 ×5 and 167167747 ×2
     - 47008038, 61123307, 61287212, 194171102, 668665516, 921499181
     - 5119060, 1223205804, 24717845
   - **Fix:** a riding cell drops only if it is a bump on its own way: higher than the median of its riding neighbours + 0.5 m, and then only to that median, not to the foot.
   - Removing the rule entirely made 45779956 worse (0.9 → 7.2 m), so the gated rule stays.
   - Shots: `compare/calvaire-a.jpg`, `compare/calvaire-b.jpg`, `compare/steps-61123307.jpg`.
2. **Stage 17, riding spikes: plateau pairs.** Two adjacent DTM spikes, such as the 484 m pair on 45779956, survived the single-spike rule. They do not exceed their max neighbour, because that neighbour is the other spike.
   - **Fix:** a second rule lowers a vertex to the median when it is more than 1.0 m above its 2nd-highest neighbour, with at least 4 riding neighbours.
   - Shot: `compare/footway-45779956.jpg`.
3. **Stairs** (61123307, 53644679, 1223205804, 1085770827): these were mostly cause 1, and they ramp now.
   - Still open: 340412366 at (221.7, −731.1) and the new 1307019509. Both sit next to a parallel way on another level, and their step is set at splat by the profile of the other way. More below.
4. **Stage 16, roof parks: Mon-Repos footway 360123305.** **Decision: the footway belongs on the roof.**
   - It is a layer-1 walk on the car-park roof of building 1012. Its ends meet the street at 511.2–511.4 m, and the roof sits at 511.6 m.
   - The terrain can't carry it. I added a band that lifts the roof-way riding cells (`CC_RP_BAND=1`). It made the footway flat at 511.6 and took 8 ledges off.
   - But the ground under the band reaches the façade. With the 2 m grid it raised 4–6 m pyramids through the rendered car-park wall, even with outline erosion.
   - **The band is off by default.** The bake is the same as round 5: 1031 vertices, mean 4.13 m. The wide shot is clean: `compare/monrepos-wide-cam.jpg`, `compare/monrepos-roof-cam.jpg`.
   - The proper fix is a roof deck (see "for buildings").
5. **Pont Bessières approaches** (from the bridges README). The approach decks `approach/35295146` and `approach/35295147` froze the street ends 2.2 m under the deck, and the grade envelope pulled the profile down.
   - **Fix:**
     - Pinned deck ends (`PINNED_DECK_ENDS`) drop those two approach decks at load.
     - The raw profile is set to the deck height within 14 m.
     - The deck flush holds 10 m flat.
     - The per-way clip bounds widen toward the deck.
   - **Result:** approach ramps are now 1.3 m (east, 515.3 → 514.95) and 0.2 m (west, 514.8). They were 14–20 m. The grey lobe over the Rue Caroline zebra at p035 is gone.
   - Shots: `compare/p035-bessieres-east.jpg`, `compare/bessieres-west.jpg`.
   - Side effect: see test 1 below.
6. **Ouchy quay coping (ouchy-w13-01).**
   - **Terrain:** new stage 18b `quay_shore` in `surface_polish.py`. Land vertices within 2.9 m of a quay line go to the 75th percentile of the promenade around them: raise ≤ 2 m, lower ≤ 1 m, never lower a protected or riding vertex. The lake vertices in front slope down to the bed so no green lip shows.
     - 1549 vertices levelled, mean 0.67 m.
     - Quay segments with ground 0.6 m or more below the coping 1 m inland: 944 → 610.
   - **`quays.js`:** new `PROM_MAX = 0.3`. The coping never stands more than 0.3 m above the promenade 2.6 m inland. `RAISE_MAX` stays 0.9, now only as the limit for a real step.
     - 0.12, as suggested, left a saw-tooth coping edge at the Beau-Rivage tip, the round-4 teeth (ouchy-w11-18). 0.3 is the compromise.
   - **Result:** the rider at p157 is no longer sunk, and Osches and CGN are unchanged.
   - Shots: `compare/p157-nautique-3way.jpg`, `compare/beau-rivage-tip-cam-3way.jpg`, `compare/cgn-basin-cam-3way.jpg`, `compare/p155-osches.jpg`, `compare/p158-osches.jpg`. The 3-way shots show before, then 0.12, then 0.3.

## Tests

- `CI=true npm test` on the final data: 352 tests, 349 pass. The log is `npm-test.log`.
- The terrain, ground and water tests pass after the `PROM_MAX` change: 29/29.

The 3 failures were attributed on a `/tmp` copy with files swapped to HEAD:

1. **`roads.test.js` "Pont Bessières…": "abutment piers stand at / beyond the OSM span ends".** This is my approach fix meeting `build_roads.py`.
   - `bridge_structures()` extends the axis toward the outline end while the ground is within 0.6 m of the deck end.
   - The west street is now flush at 514.8, so the axis grows about 9 m west: 215 stations instead of 175, and L = 103.4 m.
   - `bridgeLayout()` centres the 80 m span on L, so the piers and vaults shift.
   - **For bridges / roads:** don't extend the axis at ends fixed by `DECK_ENDS`, or have the Bessières layout centre on the OSM span ends instead of on L.
   - The new wall-on-way clusters at both Bessières ends probably have the same cause: wall 916821925 (157.8, −804.6), 1086374543 (215.7, −742.0), prop 919950621 (244.4, −734.8).
2. **`roads.test.js` "through-tunnels run on the grade": 24976122 ends at 442.43, expected 442.49 ± 0.05.**
   - This is a feedback loop: walls portal `y0` ← terrain at the mouth; roads `ys` ← portal `y0`; corridor pins ← `ys`; splat ← pins.
   - Each round loses about 0.02 m at the east Fraisse mouth. Splat snapshots across my bakes: 442.48, 442.46, 442.44, 442.42.
   - No corridor stage of mine moves that cell after splat. The cause is in walls (see `for-walls.md`).
3. **`traffic-placement.test.js` "shipped parked cars pass every rule": 6 kerb violations around (−562, 642).**
   - The test passes with every current file except `src/world/roads/build.js` at HEAD. It fails with the current `build.js`, even with HEAD terrain, roads and network.
   - This belongs to the roads fixer: `parked.json` needs regenerating against the new lanes. The orchestrator's traffic rerun should cover it.

## Open items (not worked)

- **Multi-level splat cases.** Untagged crossings or parallel ways on two levels where one profile flattens the other: 1394931027, 45779956 (improved but not 0), 1358629991, 1219341746, 53289878, 45193530, 33819043, 340412366, 128555678 / 706343955, 1307019509. These need `layer` tags or explicit decks from roads; a 2 m heightfield can't hold both levels.
- **Mon-Repos 360123305 / 304691295:** about 7 ledges, which need the buildings roof deck.
- **Water clusters:** the 6 stay. Two of them, 956063203 steps at (−813.8, 667.1) and 32851947 at (−957.6, 831.9), are lake-mask notches where the path runs over the mask. They need either a mask fix (water) or a deck.
- Not worked: the w12 terrain-owner findings in `reports/visual-qa/w12/by-owner.json`, and "pale ground" (slopes-w11-13 / oldtown-w11-21; ground-shader paved mask).
- Quays: 610 segments still have a > 0.6 m drop 1 m inland, mostly where buildings or decks protect the shore cells.

## Budget

- Heightfield-only changes, plus a few loops over quay endpoints at quay build time in `quays.js`.
- No per-frame cost, draw calls or triangles added.

## Notes for other owners

- **Buildings:** add footways 360123305 and 304691295 as `roofways.json` decks on building 1012 at about 511.6 m, or drop 1012's colliders under them. The robot shows 3 wall-on-way against `building:1012` once the footway is level. 1012's NW outline also needs a wall or façade down to the street.
- **Bridges / roads:** test 1 above (Bessières axis extension), and the multi-level list under open items.
- **Orchestrator / traffic:** I re-ran `build_roads.py --bridges-only` after the final bake, so `bridges.json` and `roads.json` ys are fresh. Traffic needs its rerun. Parked cars: test 3.
- **Walls:** see `for-walls.md`.

## Diagnostics left in `condition_corridors.py` (off by default)

- `CC_SNAP=<dir>` saves a `.npy` after each stage.
- `CC_DRY=1` skips the writes.
- `CC_TRACE=<ids>` prints way profiles.
- `CC_RP_BAND=1` turns on the roof-way band.

Tools are in `tools/`: `attrib.py`, `diff.py`, `win.py`, `prof.py`, `walls_near.py`, `quay_teeth.py`.
