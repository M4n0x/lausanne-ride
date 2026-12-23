# Round 5 fixes: walls and the ground shader

Shots were taken at the inspectors' teleports (`views.json`), 1600×900, on `/tmp/fix5-walls` served on port 4301.

- `before/` is the round-4 final bake.
- `after/` is this round's final bake.
- `compare/<id>.jpg` puts before on the left and after on the right.
- Three nearby views have no before: `x-bellerive-cam`, `x-curtat-near` and `x-oscherins-near`.

## What changed (systemic first)

1. **Wall detection no longer drifts between bakes.**
   - `walls/build.py` used to detect walls on the baked `height.bin`, which already held the previous stage 12.
     So the wall set swung from bake to bake: 1,346, 1,104, 1,352, 1,070, then 1,277. That is how the round-4
     Oscherins and Curtat walls came and went.
   - Stage 12 now saves the ground it receives to `data-raw/terrain/height.pre-walls.bin`, and detection reads
     that. `--heights` still reads the baked ground.
   - The next two bakes gave 1,290 and 1,289 walls.
   - If the file is missing (fresh checkout), detection falls back to `height.bin`.
2. **Wall-end rule (stage 12).** Past each end of a wall, a low-side vertex within 2.9 m that stands more than 0.3 m
   above the street level 4 m further out comes down to it. 1,435 cells. Riding cells are excluded: including them
   broke the corridor step test (95.7 % < 96 %).
3. **Portal wings.** Short bank walls (up to 10 m) now run from each headwall end out along the road, wherever no way
   or footprint is in the way. They replace the fins where the hill met the road.
4. **Guard rings and spot portals.**
   - `SPOT_RINGS` takes a minimum run of 2.5 m, and rings now gap at any way surface.
   - New `SPOT_PORTALS`: an underpass mouth at the foot of a stair with no tunnel way in the data. Depth 0, so no dig.
5. **Ground shader** (cache key v9):
   - On paved-mask cells, the photo colour is desaturated (gare-w11-18).
   - Bright unpaved ground off the ways is pulled down to grey-brown.
   - The paved mask fades out on slopes over about 10°.

**Terrain-steps check** (`steps-before.json` is the round-4 final, `steps-after.json` is now):

| kind | walls | front peaks > 0.3 m | > 1 m | visible dips behind |
|---|---|---|---|---|
| drop, before | 471 | 9,557 (5.2 %) | 1,412 | 6,940 |
| drop, after | 679 | 9,911 (3.5 %) | 1,114 | 17,375 |
| bank, before | 536 | 3,153 (2.0 %) | 516 | 1,030 |
| bank, after | 547 | 1,844 (0.8 %) | 392 | 1,869 |
| osm, before | 51 | 1,129 (4.3 %) | 170 | 1,599 |
| osm, after | 44 | 730 (2.6 %) | 105 | 1,905 |

The drop walls' visible dips went up, from 6,940 to 17,375. That is road-side ground more than 0.3 m below the
parapet base beyond the cap. There are more drop walls now (detected on the unbaked ground), and I didn't get to it
this round.

## Per finding

| id | status | note |
|---|---|---|
| oldtown-w11-02 (Curtat regression) | not fixed | No wall was removed there: the bank wall is the same as in git HEAD. The mound is a DTM bump of 3 m at (457, −872). It sits on footway 713470250's riding core, beside building 760's corner, and stage 12 never moves riding cells. Lowering riding cells at wall ends fixed it but broke the corridor step test, so I reverted that. For terrain or roads: one riding-core vertex, 534.2 m against 531 m around it. `compare/oldtown-w11-02.jpg` |
| flon-w11-07 | improved | The wedge on the right of the ramp has gone. `compare/flon-w11-07.jpg` |
| slopes-w11-04 | improved | No wedge at the pose. `compare/slopes-w11-04.jpg` |
| stfrancois-w11-02 | improved | The sawtooth along the left bank has gone; it is a smooth bank. `compare/stfrancois-w11-02.jpg` |
| flon-w11-05 | improved | No wedge along the stone wall. `compare/flon-w11-05.jpg` |
| gare-w11-05 (wall part) | fixed in round 4 | The Montbenon rim wall is gone and the façade closes the rim. `compare/gare-w11-05.jpg` |
| ouchy-w11-14 | fixed | The wall set is stable now; the corner is clean in the after shot. In the intermediate bake a different wall set left a toothed bank there. Nearby view: `after/x-oscherins-near.png`. `compare/ouchy-w11-14.jpg` |
| ouchy-w11-02 | fixed | The Bellerive stair has an `nt` guard arc and a portal with a dark arch opening at its foot. Nothing touches the ground there, which is below lake + 0.5 m. `after/x-bellerive-cam.png` |
| slopes-w11-03 | improved | Wings were added at the south mouth of Avenue d'Ouchy. At the north mouth, which the inspector shot, a footway runs where the wing would go, so the fin there remains. `compare/slopes-w11-03.jpg` |
| oldtown-w11-01 | improved in round 4 | The ramp is gone and the tunnel is open. Wings were added at the east mouth (178, −1257). At the west mouth (Place du Tunnel), footways 127678457 and 1255197341 sit where the wings would go, so the grey fins remain there. `compare/oldtown-w11-01.jpg` |
| gare-w11-18 | fixed | The green smudges on the Place de la Gare paving have gone, because the photo is desaturated on paved-mask cells. `compare/gare-w11-18.jpg` |
| slopes-w11-13 | not fixed | The pale verge is inside residential way 25748532's paved-mask width, outside the road mesh, and nearly flat, so the slope fade doesn't reach it. For roads: the way width over-covers the verge. `compare/slopes-w11-13.jpg` |
| oldtown-w11-21 | not fixed | No visible change at the pose. The pale campus ground is probably inside paved areas or ways. `compare/oldtown-w11-21.jpg` |
| ouchy-w11-17 | not fixed | Orthophoto resolution: the garden layout needs real geometry (heroes or surfaces). |
| gare-w11-24 | not mine | A raycast hits `roads:tile:3`: the cobbles on the bank are the roads area mesh draped over the slope. For roads. |
| gare-w11-03 | not mine | `buildings:2,4 3,4 2,5 3,5`, a low stone block footprint (round-4 raycast). For buildings. |
| gare-w11-07 | not mine | `buildings:4,2 5,2 4,3 5,3` at y ≈ 496.7 m. For buildings. |
| oldtown-w11-08 | not mine | None of my walls is within 25 m: it is the heroes' Esplanade parapet. For heroes. |

## Tests

- `CI=true node --test test/terrain-corridor*.test.js test/walls*.test.js test/landmarks*.test.js`: 15 pass, 0 fail.
- `CI=true npm test`: 330/330.
- The two failures the other fixers saw after the 09:16 bake are fixed:
  - Corridor steps: the wall-end rule no longer touches riding cells.
  - The 3 wall points on a riding surface were the Bellerive ring crossing footway 45779408. Rings now gap at ways.
- Robot `--quick` (`reports/robot/w12-walls`): 65 actionable spots, against 88 in round 4. **0 `walls:` blockers.**

## Budget

- Walls: 1,283 (osm 44, drop 679, bank 547, portal 13).
- Wall mesh: 84,136 triangles (round 4: 101,492), plus caps 4,230.
- Draw calls unchanged. `walls.json.gz` is 67.7 KB.
- No per-frame allocations. The shader adds a few ALU ops in the near path.

## Notes for other owners

- **Terrain/roads:**
  - The Curtat riding-core bump at (457, −872), above.
  - The stage-12 pre-walls heightfield lives at `data-raw/terrain/height.pre-walls.bin` and is rewritten on every
    bake. Any change to stages before 12 changes the detected walls, as intended.
- **Roads:**
  - gare-w11-24: the area mesh is draped over a bank.
  - slopes-w11-13: the way width runs over the verge.
- **Buildings:** gare-w11-03, gare-w11-07.
- **Heroes:** oldtown-w11-08.

## Files changed

- `pipeline/walls/build.py`:
  - pre-walls detection;
  - portal wings;
  - `SPOT_PORTALS`;
  - ring gaps at ways and `min_run`;
  - `runs_from(min_run=)`.
- `pipeline/terrain/condition_corridors.py`, stage 12 only: writes the pre-walls heightfield, plus the wall-end rule.
- `src/world/terrain/ground-shader.js`: paved desaturation, the pale rule, the paved-mask slope fade; key v9.

# Part 2 (road QA w12 ids)

The "before" images are the inspectors' own shots of the round-4 build. The "after" images are in `after-p2/`, and
side-by-side pairs in `compare-p2/<view>.jpg`. Views: `views-p2.json`, the inspectors' teleports and cameras.

## What changed

1. **Coping slit** (`src/world/walls/index.js`, ouchy-w12-04). The face stopped at the foot of the coping lip, and the lip
   stands 6 cm proud of the face. Seen from below, the open underside showed sky through the hollow coping slab. The face
   now runs up behind the lip to the top: same triangle count, and it fixes every wall at once.
2. **Through-barrels for short underpasses** (slopes-w12-01, gare-w12-06, oldtown-w12-01).
   - `walls/build.py` `barrels()`: a tunnel chain of ≤ 75 m with a portal at both ends becomes one new
     `k: 'barrel'` entry, from headwall to headwall. It has a floor, a ceiling and walls in 3 m slices. Light falls from
     daylight at both mouths to a lit-tunnel level inside, with a ceiling light every 6 m.
   - Both portals get `thru: 1` and `d = 0`, so there is no dig any more. The embankment, and the rail draped on it,
     stay put.
   - The ground shader discards terrain fragments inside each barrel volume (16 segment slots; `uHole*`, loaded in
     `loadGroundClasses`). Past each headwall the hole reaches 2.9 m out, but there it removes only terrain above road
     level. That is the grid triangle from the road vertex up to the hilltop vertex, which rose about 4 m in front of the
     Barre east mouth.
   - Barrels are render-only: colliders, stage 12, `terrain-steps` and the walls test all skip them.
   - The three barrels are Fraisse (24976122), Avenue d'Ouchy (274137051) and Barre (23405137).

## Per finding

| id | status | note |
|---|---|---|
| ouchy-w12-04 | fixed | No sky slit along the wall top. `compare-p2/f01-p027-floating-roof.jpg`. At Pont-du-Diable (p036) the inspector's camera is now inside a tree; the cause is the same, so the same fix applies. |
| gare-w12-06 | fixed | Both Fraisse mouths are open: you see a lit barrel and the far mouth's daylight. `compare-p2/w11_04-v02b-fraisse-north-cu18.jpg`, `compare-p2/w11_04_ex-v02-fraisse-south-cu05.jpg` |
| slopes-w12-01 | improved | **Avenue d'Ouchy:** open through to daylight. `compare-p2/v-slopes-w11-03.jpg`. The mounds beside the mouth remain. **Montolivet** (1178052308): its chain continues into tunnel way 32270935 with no portal at the far end, so it stays a 10 m dark box. `compare-p2/c03-montolivet-underpass-blocked.jpg` |
| oldtown-w12-01 | improved | **Barre, both mouths:** the terrain ramp in front of the east headwall is gone and the barrel shows, with its lights. `compare-p2/f02-placette-tunnel-east-portal.jpg`, `compare-p2/p020-placette-du-tunnel-chase.jpg`. For **roads**: a ramp still climbs inside the tunnel. It is the roads mesh (`roads:tile:1`) of tunnel way 23405137, draped over the hilltop at 529.9 m, while the road at the mouth is at 517 m. For **traffic**: cars follow the same draped profile up the wall. Through a tunnel, both should run at the mouths' level (portal `y0` 516.9 → 517.0 m). The same applies to Fraisse (436.2 → 442.5 m) and Avenue d'Ouchy (442.7 → 441.2 m). |
| flon-w12-05 | not fixed | The teeth are my 6 m drop wall (pedestrian way, (−283, −797) → (−270, −780)) under Rue du Grand-Pont. Grid triangles show across its face, and ground behind it alternates 481/487 m (the face-rule trough). I didn't get to it this round. `compare-p2/p076-place-de-l-europe-chase.jpg` |
| ouchy-w12-03, slopes-w12-04 | improved (part 1) | Wedges are down overall (table below). I did no spot work on them. |
| gare-w12-15 | not fixed | The Derrière-Bourg terrace edge at (252, −528) drops 8 m within 2–4 m of the footway. Drop walls sit at `max(hw + 0.5, 2.2) + 2.9` m off the centreline (the round-4 verge that took pyramids off the parapets), which is beyond this cliff edge, so no parapet is generated. A rule for a cliff closer than the verge is needed: put the parapet at the edge, with no verge. `compare-p2/p030-unnamed-chase.jpg` |
| flon-w12-09 | not fixed | The Montbenon terrace edge above the restored car park 1038 has no parapet. My round-4 façade rule drops drop walls that have a façade 0–5 m below them on their low side, and that is this edge. The "obelisk" is not in my shot. `compare-p2/x-w12-montbenon-obelisk.jpg` |
| stfrancois-w12-05 | not reproduced | The ground at (−2, −551) is unchanged since the pre-walls bake. In my shot the camera ends up beside a new building wall, with the rider below, so it can't be compared. `compare-p2/p116-unnamed-chase.jpg` |
| stfrancois-w12-02 | not looked at | |
| slopes-w12-15, oldtown-w12-21 | not fixed | As in part 1: the paved mask covers them. `compare-p2/v-slopes-w11-13.jpg`, `compare-p2/w11-21-bugnon-sand.jpg` |
| ouchy-w12-33, flon-w12-13 | not looked at | |

## Numbers

Final bake, taken and released under the lock by me: 1,282 walls (osm 44, drop 674, bank 548, portal 13, barrel 3).

| kind | front peaks > 0.3 m | visible dips behind |
|---|---|---|
| drop | 3.6 % | 17,405 |
| bank | 0.8 % | 1,847 |
| osm | 2.6 % | 1,914 |

These are back to part-1 levels. One intermediate measurement read drop 4.5 %, bank 1.9 % and osm 3.1 %. That was after a
second bake (terrain's) wrote `height.bin` at 09:34, while my 09:31 bake still held the lock; the lock was gone when
mine finished. Re-baking fixed it.

## Tests and budget

- `CI=true npm test`: 338/338.
- After the final bake: `node --test test/terrain-corridor*.test.js test/walls*.test.js test/landmarks*.test.js`, 15/15.
- Robot `--quick` (`reports/robot/w12-walls-p2`): **0 `walls:` blockers**; 86 actionable spots (ledge 54, wall-on-way 26).
  This was run on the overlapped terrain, before the final re-bake.
- Wall mesh: 84,158 triangles, net +22 against part 1 (the barrels replace the two portals' recessed boxes and lids); caps 4,230. Draw calls unchanged.
- The ground shader adds a 16-slot loop that breaks at `uHoleN` (3 barrels = about 6 segments). No per-frame allocations.

## Part 2b

**Corridor test** ("corridors: no wall crosses a way that runs through the station", `test/hero-gare.test.js`). It
passes now: 6/6 in that file, and `CI=true npm test` is 339/339. The test compares the hero-gare colliders
(`public/data/hero-gare/gare.json`) with `roads.json`, and reads no walls data. The failure most likely came from
`roads.json` being rewritten mid-run (it is modified in the tree, last written at 09:47).

**stfrancois-w12-14** (green on paving): improved. Four causes, all in `ground-shader.js`, cache key v15:

1. **Load order (the main cause at Rue Mathurin-Cordier).**
   - The ground classes, meaning the paved mask that stops tree crowns over streets reading as grass, load 4 s after
     `ready` (in `terrain/index.js`, not mine). They then wait for a lawn pass of several seconds.
   - The inspectors shoot about 2.5 s after the teleport, before any mask is up.
   - Now the paved mask and the tunnel holes are uploaded first (`uClsOn = 0.75`). Lawn-dependent rules wait for the
     lawn pass (`uClsOn = 1`).
   - With the masks in, the p048 lane is plain asphalt: `after-p2b/p048-rue-mathurin-cordier-chase-masks.png`. At
     2.5 s it is still green: `compare-p2/p048-rue-mathurin-cordier-chase-shader.jpg`.
   - For terrain: start `loadGroundClasses` earlier than `ready + 4000 ms`. For QA: wait about 15 s after load
     before judging ground colours.
2. **Canopy over unmapped paving.**
   - Place de la Gare at (−361, −365) is in no way or area.
   - New rule: flat ground with a way or area within 6 m, no lawn in the grass layer's mask, and a non-green 24 m
     neighbourhood counts as paving under crowns. The photo green there is removed and desaturated.
   - The neighbourhood gate keeps unmasked park lawns green: slopes-w11-04 went grey without it.
   - Result: the gare-w11-18 smudges are gone. `compare-p2/gare-w11-18-shader.jpg`, `compare-p2/slopes-w11-04-shader.jpg`
3. **Slope thresholds.** The round-4 embankment rule (grass and earth on unmasked slopes) and the part-1 slope fade of
   the paved mask applied from about 10°, which catches steep streets. Both now start at about 20°.
4. **Steep cells inside the paved mask** get concrete instead of grass, as at road edges on banks. The paving
   desaturation goes from 0.6 to 0.85.

Checked with no regression: stfrancois-w11-02, oldtown-w11-02, ouchy-w11-17, the tunnels (Barre now shows clear
through to the far mouth), and Avenue du Tribunal-Fédéral (p081).

The shader cost is 4 more texture taps in the near path. No per-frame allocations.

## Part 2c

**stfrancois-w12-12** (Béthusy pitch): improved.

- **No floating surface.** Pitches are not a separate mesh: the ground shader paints them onto the terrain (turf
  colour and lines from `terrain/pitches.json`).
- **Cause.** OSM pitch 46788227 is fitted as a 104 × 55 m rectangle. It runs off the flat field and down a bank of
  about 8 m at its east end (542 → 534 m). The flat turf colour and lines painted over the undulating bank looked like
  a sheet lifting off the hill.
- **Fix.** Pitch paint now fades out from about 4° of slope, so the bank keeps its own grass and the flat part keeps
  the lines. Images: `compare-p2/cu07-p051-lawn-gap.jpg`, `compare-p2/p051-avenue-de-bethusy-right.jpg`, and
  `after-p2c/bethusy-high.png` from above.
- **What remains.** The dark band at the right of cu07 is a real fold in the DTM where the bank starts, not a gap.
- **For whoever owns `pipeline/ground/build_pitches.py`:** clip the fitted rectangle to the OSM polygon, or to its
  flat part.
- **Not touched:** the footway 330271569 part of the finding (paving buried under grass, at (600.7, −656.6)).
- Shader cache key v16. The cost is one multiply.

## Part 2d (terrain's final report)

**Shipped data.** The data in the tree is my 09:42 bake (`height.bin` 09:42:03, `walls.json.gz` 09:42:05, 1,282
walls). It ran the full order (walls, corridors, walls `--heights`, quays, landmarks) with terrain's stages 16–18 in
the code. It is not terrain's run79 with 1,279 walls.

**Place de l'Europe block** (−283, −748): not reproduced in the current data.
- No wall in `walls.json.gz` is within 25 m.
- The ground there is flat at 479.1–479.9 m (stage 18 fill).
- A raycast from the plaza hits only terrain. The view from above shows a flat plaza:
  `after-p2c/place-europe-pit-high.png`.
- The block was in the earlier wall set. Detection now reads the ground before stage 12, so the set is stable and the
  block should not come back.
- If it does: stages 16 and 18 run after stage 12, so detection can't see them. The fix would be for detection to read
  the baked heights inside `PIT_FILLS` boxes and `ROOF_PARKS` grids.

**Mon-Repos roof-park edge** (footway 360123305): not fixed. It needs a decision from terrain first.
- The footway's DTM level is street level, about 502 m along (520, −559) → (476, −580).
- Stage 16 lifts only "inner" roof vertices. The footway lies inside the roof grid, so it stands at 511.6 m in its
  middle stretch and 503–504 m at its ends. It crosses the lifted edge several times; those are the robot's ledges.
- A wall along the edge would therefore sit on the footway in places, giving wall-on-way blockers.
- **For terrain:** choose one of two options.
  - **Keep the footway at street level.** Exclude its riding band plus 1 m from the stage-16 lift. The edge then runs
    at a fixed offset beside the footway, and I can add a bank wall along it.
  - **Put the footway on the roof.** Lift the whole band. I then put a parapet on its outer side.
  - Once the edge is clean, my detection can see it (reading baked heights inside `ROOF_PARKS` grids, as above) and
    build the wall automatically.
