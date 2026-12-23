# Roads: round 5 fixes (QA w11 findings still open)

Before shots: `before/<id>.png`. After shots: `after/<id>.png`. Both sets come from the same views (`views.json`: the inspectors' own views where they exist, otherwise a teleport to the reported x/z).

How the before shots were taken:
- Most come from the round-4 build.
- These views were added during the round and shot with a build that already had the junction-disc and zebra code changes, but still the round-4 data: flon-w11-11, slopes-w11-07, oldtown-w11-05, gare-w11-14 and slopes-w11-18.

## Systemic causes found and fixed

1. **Junction discs stood over the ribbons**, which caused flon-w11-16. This is a new finding.
   - The discs were draped on the terrain. Ribbon cross-sections are clamped and simplified, so they run up to about 20 cm under the ground at a junction.
   - The disc therefore stood over them as an 8–14-sided polygon. It cut crossing paint and made polygonal wedges.
   - Fix: discs are now laid on the ribbons drawn at that point, using a ribbon `SurfaceGrid` plus 1 mm. Away from the ribbons, they follow the terrain shifted by the centre offset.
   - Disc sides are reduced (10/8/5 sides) to pay for it.
2. **Zebra bars were too coarse.** Bars 4 m long had a column only every 1.33 m, so they sank up to 4 cm under a junction crown.
   - Fix: `markings.js barColumns` samples every 0.25 m and keeps a column wherever the drawn surface bends by more than 4 mm. All rows of a bar share the same columns.
   - Cost: about +300 triangles in total.
3. **Zebras were drawn twice**, which caused slopes-w11-15. A marked crossing way was drawn on top of the markings.py zebra line for the same crossing, offset from it, which fused the bars.
   - Fix: the crossing way is skipped when a markings.py zebra lies within 2.5 m. The markings line wins. 63 duplicates in total.
4. **Paved areas ran through buildings**, which caused ouchy-w11-03 and flon-w11-11.
   - Fix: areas now stop at the walls of ground-standing OSM buildings (layer 0, no `min_level` or `min_height`). Removed: pavers 378 m², slabs 32 m², gravel 1 m², asphalt 1,677 m².
   - Also, foot ways whose end node lies inside a building, with no `building_passage` or `covered` tag, now stop at the façade. These are listed in render.json `trim`: 14 ways, 11 of them drawn.

## Status per finding

| id | status | before / after | note |
|---|---|---|---|
| flon-w11-16 | **fixed** | before/flon-w11-16.png, after/flon-w11-16.png | The crosswalk bars on Place de l'Europe are whole: causes 1 and 2 above. |
| slopes-w11-15 | **improved** | before/slopes-w11-15.png, after/slopes-w11-15.png | The bars are now separate (cause 3). A short dash still crosses the right-hand bars. |
| ouchy-w11-03 | not fixed (paint changed) | before/ouchy-w11-03.png, after/ouchy-w11-03.png | The area no longer runs into the school, but the rider still faces the same wall: the OSM way leads there. |
| flon-w11-11 | not fixed | before/flon-w11-11.png, after/flon-w11-11.png | The Ansermet area outline is cut at the building. The alcove the rider reaches is part of the building model; for buildings. |
| slopes-w11-07 | not mine | before/slopes-w11-07.png, after/slopes-w11-07.png | Service way 48246260 doesn't cross any OSM building. The wall is an annex the buildings layer draws. |
| gare-w11-14 | not mine | before/gare-w11-14.png, after/gare-w11-14.png | Path 46612413 runs into the railway viaduct abutment, which isn't a building; for rail. |
| oldtown-w11-05 | not mine | before/oldtown-w11-05.png, after/oldtown-w11-05.png | Footbridge 241870268 doesn't touch any building footprint (the school is 0 m away but not crossed). |
| slopes-w11-12 | not fixed | before/slopes-w11-12.png, after/slopes-w11-12.png | Junction discs no longer stand up (cause 1). The pale prong is sidewalk ribbon 1358985703 and is still there. |
| stfrancois-w11-08 | not fixed | before/stfrancois-w11-08.png, after/stfrancois-w11-08.png | The sawtooth on the slabs beside service road 212462877 is still there. |
| oldtown-w11-15 | not fixed | before/oldtown-w11-15.png, after/oldtown-w11-15.png | The Riponne setts patches are still there. |
| stfrancois-w11-06 | not mine | before/stfrancois-w11-06.png, after/stfrancois-w11-06.png | No roads geometry stands more than 2.5 m above the ground within 40 m of (−155.7, −708.8) except the Grand-Pont itself, from x −180 westwards. The floating slab and beam belong to buildings. |
| flon-w11-12 | not mine | before/flon-w11-12.png, after/flon-w11-12.png | Terrain dip before the Grand-Pont east end (round 4). |
| flon-w11-08 | not mine | before/flon-w11-08.png, after/flon-w11-08.png | The Charmettes ridge is terrain or walls. |
| oldtown-w11-13 | not fixed | before/oldtown-w11-13.png, after/oldtown-w11-13.png | The hump is in the DTM; needs terrain. |
| slopes-w11-08 | not mine | before/slopes-w11-08.png, after/slopes-w11-08.png | Garage roof needs a parapet; for buildings. |
| ouchy-w11-08 | not fixed | (no view) | The Espace Jacques-Rogge plaza is OSM asphalt, laid flush against the Quai d'Ouchy carriageway with no kerb between them. Fixing it needs a kerb line between pedestrian areas and carriageways, which I didn't get to this round. |
| gare-w11-16, gare-w11-17, ouchy-w11-22, stfrancois-w11-21, ouchy-w11-25, flon-w11-21, flon-w11-28, stfrancois-w11-12, flon-w11-26, ouchy-w11-15, ouchy-w11-16 | not fixed | before/ and after/ | Not attempted in the time budget. Junction discs and zebras changed everywhere, so recheck these on the new build. |
| slopes-w11-18 | not fixed | before/slopes-w11-18.png, after/slopes-w11-18.png | Not attempted. |
| flon-w11-14, oldtown-w11-12, slopes-w11-01 (round 4) | unchanged | after/ | Shots kept for the record. |

## Robot clusters (reports/robot/w11-final/stuck.json, owner "bridges")

Diagnosed, not fixed.

**Piers on a way (7 clusters).** No ground way passes through any of these piers: I checked every non-bridge way's line against the pier footprint.
- The ways the robot logged are the bridge decks themselves: 1266301414, 1528719447, 1087530964, 1358631296, 1307019505, 44613019 and 281308703.
- The riders were on the ground under the deck, for example at y 447 under a 452–455 m deck.
- So they got under the deck some other way: falling off it, or the route teleporting them to the ground. The piers are not the cause.

**Railings (4 clusters):**
- metro:m1 is for metro.
- chain/864114865 is the railing at the Place de l'Europe footbridge.
- chain/375289921 (2 clusters, at 78, −703) is a footbridge whose west end is 0.6 m above its approach.

**Ledges (3 clusters):**
- 344984084: steps, 1.28 m step at the bottom.
- 44647283: 0.64 m step at the deck start; its approach exists.
- 53636725: an OSM bridge footway dropping 6.3 m over 9 m.

**Water (1 cluster):** footbridge 24838233 is at 373–374 m over the lake; the rider left the 2 m deck.

## Tests

- `node --test test/roads*.test.js`: 4/4 pass, including "render geometry fits the budget".
- `CI=true npm test`: 328/330. The two failures are not roads:
  - **terrain-corridor:** "steps ≤ 0.3 m on ≥ 96 %" gives 95.7 %.
  - **walls:** "no wall point on a rideable way surface" finds 3 points.
  - Both appeared after terrain and walls were re-baked at 09:16. My last roads.json write was at 09:12, and roads.json way geometry (`pts`) for ground ways didn't change this round.

## Budget

- **Triangles:** 667,540 without bus stops, down from 670,781 in round 4. The budget test with bus stops passes, under 680,000.
  - Fewer disc sides: about −9k.
  - Zebra columns: about +0.3k.
  - Areas cut at buildings, data re-run: about +1.5k.
- **Draw calls:** unchanged.
- **Frame cost:** no per-frame allocations. Build time goes up by one extra `SurfaceGrid` build at load (ribbons only, sliced with `tick`).

## Notes for other owners

- **buildings:**
  - stfrancois-w11-06: the floating slab and beam are not roads.
  - flon-w11-11: the Ansermet alcove.
  - slopes-w11-07: annex walls across service way 48246260.
  - slopes-w11-08: a parapet on the garage roof.
- **rail:** gare-w11-14, a path into the viaduct abutment at (−882, −419).
- **terrain:**
  - oldtown-w11-13: the hump.
  - flon-w11-12: the dip before the Grand-Pont east end.
  - The corridor test is at 95.7 % after the 09:16 bake.
- **walls:** 3 wall points now sit on rideable ways (walls test).
- **robot/rider:** the bridge clusters show riders under decks, not piers on ground ways. Check how routes along bridge ways put riders on the ground.
- **traffic:** ouchy-w11-08 needs a kerb or lane edge between the plaza and the Quai carriageway. I can add a kerb between asphalt pedestrian areas and carriageways next round.

---

# Part 2: road QA round 4 (w12 ids)

Views are in `views-part2.json`. Shots are in `before/<id>.png` and `after/<id>.png`. The before shots come from the round-5 part-1 build.

## Changes

- **Indoor ways are dropped from roads.json** (oldtown-w12-06). Dropped: `indoor=yes`, indoor or underground non-tunnel ways, and ways with a `level` other than 0 that are not bridges or tunnels. 180 ways in all, including Rumine 744363601. The gare passages that hero-gare lists in `colliders.corridors` stay, because its test needs them. The people, traffic and robot layers read roads.json, so re-run their pipelines.
- **Stair treads are level across the flight** (oldtown-w12-07). Each tread now sits on the highest ground at its edges, quarter points and centre. Before, tilted treads let the terrain show through as dark triangles. Stair side skirts are only drawn when the tread is 0.4 m or more above the ground.
- **Steps stop at the quay face** (water fixer). Ways that run out over the lake (ground within 0.25 m of the lake level, or 0.6 m for steps) are trimmed at the shore in render.json `trim`. Beau-Rivage steps 338980868 lose 1.75 m.
- **ZONE 30 legend is smaller** (ouchy-w12-15). "30" is now 2.4 m long and at most 1.9 m across; it was 3.0 m long and up to 2.4 m across. "ZONE" is 1.4 m long and at most 2.2 m across.
- **Squares are cut around steps** (oldtown-w12-07). Steps are always cut out of paved squares, even when they lie mostly inside one.
- **Ramps at outline-bridge ends** (flon-w12-02). Pipeline and renderer can now add a ramp where an outline bridge's deck end differs from the street beyond it by 0.4–3 m. On the current terrain no bridge needs one: the 09:25 terrain bake already brought Rue du Grand-Pont up to 492.3 m at the deck end.

## Status

| id | status | note |
|---|---|---|
| flon-w12-02 | **fixed** (with terrain) | The 1.1 m step at the Grand-Pont west end is gone in after/flon-w12-02.png. The ground beyond the deck was 491.3 m against a 492.4 m deck; the terrain bake fixed it, and the ramp logic would cover it if it came back. I didn't check the missing left parapet or the south-approach notch. |
| oldtown-w12-07 | **fixed** | No terrain triangles through the treads any more. |
| oldtown-w12-06 | **fixed** (data) | The indoor ways are gone from roads.json. The crowd keeps spawning inside until people re-run their pipeline. |
| ouchy-w12-15 | **improved** | The legend is smaller. |
| slopes-w12-11 | **improved** | The bars are separate now (part 1). A bus-stop zigzag still runs into the zebra; that comes from busstops.py and is open. |
| stfrancois-w12-13 | not fixed | A white turn arrow and a bus-stop zigzag still touch the zebra on Av. Benjamin-Constant. |
| flon-w12-01 | not mine | The rider spawns beside the Passerelle deck, next to a building roof slab; for buildings. |
| flon-w12-10 | not fixed | The step on Rue du Petit-Chêne is still there; it looks like a terrain step under the ribbon. |
| slopes-w12-09 | not fixed | The Parc de Milan stairs are OSM steps cutting across the paths. |
| ouchy-w12-10 | not fixed | I haven't drawn a kerb between the plaza and the Quai d'Ouchy carriageway yet. |
| slopes-w12-27, slopes-w12-14, stfrancois-w12-10 | not fixed | Before and after shots are in place. |
| stfrancois-w12-12 | not mine | Nothing from roads is at (678.1, −756.2). Sports pitches come from `pipeline/ground/build_pitches.py`. |
| ouchy-w12-34, flon-w12-20 | not done | Lows. |

## Tests (part 2)

- `node --test test/roads*.test.js`: 4/4 pass.
- `CI=true npm test`: 332/333.
  - The one failure is traffic-wires, "11 poles on a footway". wires.json was rebuilt at 09:29.
  - roads.json only *lost* ways this round (180 indoor ones); the geometry of every remaining way is unchanged against HEAD.
  - The failure appeared together with that wires rebuild, so it is not from roads.
- The hero-gare corridor test failed while the station passages were dropped. It passes since I restored them.

## Budget

- Road triangles: 670,795 without bus stops. The budget test with bus stops passes (≤ 680,000).
  - Levelled treads with skirts from 0.4 m: steps +2.6k.
  - Dropped indoor ways and smaller discs offset it.
- Draw calls: unchanged.

## Notes for other owners

- **people / traffic / robot:** re-run your pipelines on the new roads.json; 180 indoor ways are gone.
- **traffic (wires):** 11 poles on footways after the 09:29 wires.json rebuild.
- **ground / grass:** the Béthusy pitch is `pipeline/ground/build_pitches.py`.
- **buildings:** flon-w12-01 (roof slab beside the Passerelle deck).

## Part 3 (coordinator follow-ups)

### flon-w12-01: Passerelle deck over the Saint-François car park roof

**Fixed.**
- `pipeline/roads/build_roads.py` has a new `PROFILE` table: per-way deck heights by arc length. Pseudo-nodes are inserted at the profile stations, with ids 9e12 + id·100 + k.
- Way 23406978 (the footbridge) now:
  - ramps from 495.96 m at its south end to 497.0 m at s = 12 m;
  - stays at 497.0 m across the roof of car park OSM 86090019 (s = 12–37.5 m);
  - eases down to the street at 496.3 m by s = 48 m.
- Before this, the deck lay on the DTM at about 496.2 m, under the roof slab.
- Shots of p075 (−286.9, −664.3): `before/flon-w12-01.png` and `after/flon-w12-01.png`. The rider is on the deck at roof level.

### oldtown-w12-01: through-tunnels (Barre, Avenue William-Fraisse, Avenue d'Ouchy)

**Cause.** Tunnel ways were never drawn by roads. What climbed inside the Barre mouth was the **approach** ribbons:
- Place du Tunnel 27336568 on the west and Placette du Tunnel 544983837 on the east.
- Their last 2–3 m, plus the kerbs and the junction disc, follow the heightfield cell that straddles the headwall. Over 2.5 m that cell rises from 517 m to 522 m.
- The east disc also draped up to 527 m inside the barrel, onto Place du Nord.
- The 530 m asphalt the walls fixer saw over the tunnel is Place du Nord (pedestrian 5119081), which really is up there. It sits above the barrel ceiling and is correct.
- Fraisse and Ouchy had the same effect, but at only +0.5–0.7 m.

**Fix.**
- **Pipeline:** `tunnel_grades()` in `build_roads.py`.
  - It reads `public/data/walls/walls.json.gz` portals (`k: portal`, `thru`).
  - When a tunnel way has a portal within 4 m of each end, it gets `ys`, linear in arc length between the two portal `y0` levels:
    - Barre 516.93 → 516.97 m;
    - Fraisse 436.2 → 442.49 m;
    - Ouchy 442.73 → 441.17 m.
  - roads.json now carries `ys` for these 3 tunnel ways.
  - render.json gets `mouths`, 6 zones: `[x, z, ux, uz, halfWidth, run 6 m, y0, ground at 6 m]`.
- **Render:** `src/world/roads/build.js`.
  - A tunnel way that has `ys` is drawn like a deck: flat asphalt on the grade, with its centre line, just over the barrel floor.
  - `mouthField()` wraps the heightfield for the roads layer. In front of each mouth the ground is capped:
    - within the walls terrain hole (2.9 m), at the portal level (+0.15 m, matching the hole's cut);
    - from there to 6 m out, it is kept at or above the straight grade toward the ground.
  - So the approach ribbons, kerbs, discs and paint no longer climb the headwall.
  - Junction discs at the mouths lie on the tunnel and approach ribbons only, never on the hill above.
- Shots, before | after: `tunnels-before-after.jpg`, with single frames in `before/tun-*.png` and `after/tun-*.png` (views in `views-tunnels.json`).
  - All six mouths now show the barrel with the road running level through it.
  - The Barre `before` frames were shot with a 2.5 s wait, so the barrel had not loaded in them, but the ramp is what matters there.
- A probe of the roads mesh along each tunnel (±5 m) finds no surface 0.6–5.5 m over the grade inside the barrels.
  - The only hits are 4 kerb/sidewalk points beyond the portal half-width, outside the barrel.
- New test, "through-tunnels run on the grade between their portals" (`test/roads.test.js`):
  - Barre surfaces with the fix rise at most +0.13 m over 517 m. Without the fix it is +5.23 m, so the test tells the two apart.
  - The schema test now allows `ys` on tunnel ways.

**Traffic: it does *not* pick the profile up yet.** That is outside my area, so here are the specifics for the traffic owner:
- `pipeline/traffic/build_traffic.py` skips every `w.get('tunnel')` way:
  - line ~252 (`way_nodes`, bus routes);
  - line ~270 (`car_ways`);
  - line ~442 (hard obstacles, fine as it is).
- So no car link runs through any of the three tunnels. Cars on the approaches stop at the mouth node; several after shots show a car waiting there.
- To use the new profile, change those first two skips to `w.get('tunnel') and not w.get('ys')`. The links then copy `w['ys']`, which is already linear between the portals, and `sim.js` uses link `ys` for height.
- The approach links have no `ys`, so cars there use `hf.getHeight`. In the last ~2.5 m before the Barre mouths that still climbs the headwall cell, up to +5 m right at the mouth.
  - To match the roads surface, the runtime `heightAt` could use `mouthField(hf, render.mouths)`, exported from `src/world/roads/build.js`.
  - Or traffic could add `ys` near link ends from `render.json` `mouths`.

**For others:**
- **walls:** the rider and robot collision inside the barrels is not from roads. `src/robot/graph.js` still skips tunnel ways ("no tunnels in the game").
- **walls:** the terrain hole loads late. With a 2.5 s shot wait the Barre east mouth still showed terrain over the opening; with 6 s it was open.

### Tests and budget (part 3)

- `node --test test/roads.test.js`: 5/5 pass, including the new tunnel test.
- `CI=true npm test`: **339/339 pass.**
- Road triangles: 668,501 without bus stops (was 670,795). The tunnel ribbons are added, and the discs at the mouths now lie flat. The budget test (≤ 680,000) passes.
- Draw calls: unchanged.
