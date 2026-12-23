# Fix round w12 (round 5): traffic

## How the shots were taken
- Build: production `vite build`, output in `/tmp/fix5-traffic`.
- Server: static server on port 4307.
- Shooting: `tools/shot.mjs` at 1600×900 with `?skipIntro&nohud`.
- View files in this folder:
  - `views.json`: the inspectors' teleport coordinates.
  - `close.json`: a fixed close-up showroom. It is a row of all 5 car types plus a bus, shot at the same camera positions before and after.

Moving traffic is different in every teleport shot. The car-detail findings are therefore judged on the `*-close` pairs, which compare the same car from the same camera.

## Findings

### gare-w11-22, slopes-w11-22, ouchy-w11-20, flon-w11-18 (medium): improved

All four are about glass, grilles, lamps and mirrors. They share one cause, so one set of shader and model changes addresses them together.

**Before / after shots**
- Close-ups:
  - `before-close/sedan-front34.png` → `after-close/sedan-front34.png`
  - `before-close/sedan-mirror.png` → `after-close/sedan-mirror.png`
  - `before-close/suv-front34.png` → `after-close/suv-front34.png`
  - `before-close/van-front34.png` → `after-close/van-front34.png`
- At the inspectors' coordinates:
  - `before/gare-w11-22.png` → `after/gare-w11-22.png`
  - `before/slopes-w11-22.png` → `after/slopes-w11-22.png`
  - `before/ouchy-w11-20.png` → `after/ouchy-w11-20.png`
  - `before/flon-w11-18.png` → `after/flon-w11-18.png`

**Glass**
- The windscreen, side and rear glass get a stronger street and sky reflection: the weight went from 0.1 + 0.7·F⁴ to 0.2 + 0.65·F³.
- The reflection now shows dark green tree crowns over part of the skyline, so it no longer reads as one flat colour. This also shows on bonnets and roofs through the clear coat.
- Behind the glass, the cabin parallax now has:
  - a dashboard shelf;
  - a steering wheel on the left;
  - the existing seats and headrests;
  - brighter light from the far windows.
- Every pane has a black ceramic frit band round its edge. It comes from a per-vertex edge flag in the glass UVs, so glass no longer samples the plate texture.

**Mirrors**
- The floating oval blobs are replaced by a mounted mirror:
  - a black sail plate and arm coming out of the door at the window's front corner;
  - a body-coloured housing, rounded at the front and flat at the back;
  - a mirror-glass pane in the back face.
- The outer edge stays within W/2 + 0.17 m, inside the placement `MIRROR` allowance.

**Grilles and intakes**
- Grilles have horizontal slats at a 38 mm pitch and a satin surround frame.
- Lower intakes have a diamond mesh.
- Both fade to an average shade where the pattern would alias.

**Tail lamps**
- Each lens has a smoked rim and a clear reverse-light chamber, so it reads as set into the body rather than a stuck-on red bar.
- The glow while driving is lower: 0.015 + 0.3·LED, down from 0.05 + 0.4·LED. Brake lights are unchanged.

**Front plates**
- Plates are now also drawn at the middle LOD, without the holder. They used to disappear beyond about 25 m, which is the "missing front plates" in ouchy-w11-20.

**Not done**
- The faceted C-pillar creases mentioned in ouchy-w11-20.
- The windscreen still reads dark at very flat, head-on angles.

### stfrancois-w11-19 (medium): improved
- Before / after:
  - `before-close/estate-rear34.png` → `after-close/estate-rear34.png`
  - `before-close/hatch-rear34.png` → `after-close/hatch-rear34.png`
  - `before-close/suv-rear34.png` → `after-close/suv-rear34.png`
  - `before-close/van-rear34.png` → `after-close/van-rear34.png`
  - `before/stfrancois-w11-19.png` → `after/stfrancois-w11-19.png`
- **Cause of the "pinched, boxy" rear:** the tailgate was a near-vertical painted panel. The rear glass sat on a 45° slope above it, seen edge-on from behind, and the D-pillar paint wrapped round the corners.
- **Hatch, estate and SUV changes:**
  - The tailgate is now upright, raked about 30°.
  - The rear glass covers the whole rear-facing part of the greenhouse.
  - Plan rounding at the rear is softer and the tumblehome is smaller.
- **Van rear, previously blank, with a jagged staircase of glass:**
  - two glazed rear-door windows with rubber seals;
  - a door handle and hinges;
  - the existing centre split line.
  These are drawn on the paint, so the edges are smooth at every LOD.
- **Not done:** the overall estate proportions (belt line and greenhouse height) still lean towards an MPV.

### slopes-w11-11 (high): not reproduced in traffic
- Measured with `tools/kerbprobe.mjs`: 4 minutes of simulation, sampled 36,380 times within 150 m of (172.7, 6.8).
  - Moving-car corners more than 0.3 m behind a roads-layer kerb line: 1 sample, on a straight lane (lane 874), not a turn.
  - Samples more than 15% off the drawn asphalt: 0.
- The inspector's crop (`reports/visual-qa/w11/slopes/crops/slopes-w11-11-car-across-sidewalk.png`) shows an SUV waiting at a side street's give-way line. Its rear is over the paved footway, which roads draws continuously across the side-street mouth, with a raised kerb strip behind the car.
- The car is legitimately on the carriageway path, and the kerb lines have a gap there. What reads as "across the sidewalk" is the footway surface drawn across the mouth. See "for roads" below.
- Before / after: `before/slopes-w11-11.png` → `after/slopes-w11-11.png`.

### ouchy-w11-08
Handed to roads by the coordinator; not worked on here.

## Tests
- `node --test test/traffic*.test.js`: 29/29 pass. The vehicle-mesh test covers bounding box including mirrors, normals and triangle caps.
- Full `CI=1 npm test`: 328/330 pass. The 2 failures are in other owners' tests; no traffic test failed:
  - `test/roads.test.js:150` "render geometry fits the budget": triangles 685,543.
  - `test/walls.test.js:24` "3 wall points on a riding surface".
- The shot runs reported no console or shader errors.
- No placement data changed this round, so the validator was not re-run.

## Budget
- Draw calls: +0. Everything stays in the one vehicle `BatchedMesh` and one material; the program cache key is now v9.
- Triangles per car body without wheels, LOD 0 / 1 / 2:

  | type | LOD 0 | LOD 1 | LOD 2 |
  |---|---|---|---|
  | hatch | 5064 → 5232 | 1688 → 1764 | 168 (unchanged) |
  | sedan | 5324 → 5492 | 1688 → 1764 | 192 (unchanged) |
  | estate | 5324 → 5544 | 1808 → 1844 | 192 (unchanged) |
  | SUV | 5116 → 5336 | 1768 → 1884 | 192 (unchanged) |
  | van | 5480 → 5232 | 1728 → 1684 | 192 (unchanged) |

  That is +3–4% at the near LODs, mostly the mounted mirrors and the mid-LOD front plates.
- No per-frame allocations, no lights, no new textures.
- The shader adds a few SDFs on car paint: grille, mesh, van doors and lamp rim. The glass gets 2 extra plane tests (dashboard and wheel).

## For other owners
- **roads** (slopes-w11-11): at side-street mouths with a give-way line (Avenue Juste-Olivier), the footway and kerb strip are drawn across the mouth. Cars waiting at the line, or turning, sit over it, so they read as driving across the sidewalk. Either:
  - stop the footway and kerb strip at the mouth, or
  - lower it to a flush, drivable trottoir traversant that reads as such.

  Traffic paths stay inside the carriageway; the probe above shows this.
- **roads / walls**: the two failing tests listed under "Tests".

---

# Part 2: road QA round 4 (w12 ids)

The inspectors shot the round-4 build, so their images are the "before" for every id here. The after shots are in `after2/`:
- they come from a fresh production build on port 4307;
- the views are in `views2.json` and use the inspectors' own teleport, `cam` and eval definitions, taken from `reports/visual-qa/w12/*/verify-views.json` and `views.json`.

## slopes-w12-03 (high): fixed (rider); car–car overlaps improved

### Cars driving through the stopped rider
**Root cause.** The inspectors' view teleports and then calls `__game.setCamera(...)`. That puts the game in the `'debug'` state, and the traffic layer only passed the rider to the simulation in `'ride'`. Under any tool or photo camera the bike still stood in the lane, but no car knew it was there.

**Fix.**
- `src/world/traffic/index.js` now passes the rider in `'ride'` and `'debug'`.
- The rider guard, the radar and the teleport clearing all apply again.

**Shots.**
- Before: `reports/visual-qa/w12/slopes/verify/v-slopes-w11-05.png`.
- After: `after2/slopes-w12-03-rider.png`, and `after2/slopes-w12-03-rider-20s.png` taken 20 s later. A car waits behind the bike; nothing passes through it.

**New test** in `test/traffic.test.js`: "rider stopped in a lane or in a junction …".
- The bike stands still for 40 s at each of 3 busy junctions near the station and in 3 long lanes.
- It is present from the start, so cars approach it and are not cleared by a teleport.
- Assertion: 0 car-frames where a car or bus front body overlaps the bike. It passes.

### Cars clipping through cars
**New car–car guard** in `sim.js` (`carGuard`):
- A car may not move its body into another vehicle body ahead that it doesn't already touch.
- The body's next pose is taken from its path, so lanes that converge sideways and curves are caught.
- For a bus, only the front section is checked. Checking the swinging rear sections made buses stop across junctions on top of waiting cars, which was worse.
- If two cars block each other for more than 8 s, they are despawned when out of view.
- The rider guard and the box test are now allocation-free; the old `obbOverlap` allocated arrays on every call.

**Measured** with `tools/overlap2.mjs`: 2 minutes, bodies sampled every 10 frames, bus sections drawn as they are, sides 0.1 m in.

| area | without guard | with guard |
|---|---|---|
| station | 6 | 6 |
| Avenue des Alpes | 23 | 24 |
| Ouchy | 48 | 22 |
| total | 77 | 52 (−32%) |

**What is left:**
- Mostly network geometry: lanes of two different OSM ways running side by side at about 1.6 m where they merge, for example lanes 3/27 and 1165/866.
- Articulated buses at junction J398 sweeping over a car that waits at the start of the short lane 846.
- Spawns that land on a car outside the view.

**Not zero.** A full fix needs merge-aware lanes, so cars yield where two ways join, and a rear-section sweep check for buses that doesn't deadlock.

### The other parts of the finding
- **Juste-Olivier "across the kerb":** see slopes-w11-11 in Part 1. The kerb probe finds no moving car crossing a kerb line there. After: `after2/slopes-w12-03-juste-olivier.png`.
- **Saugettes underpass bank, Monloisir:** after shot `after2/slopes-w12-03-monloisir.png`. Not investigated further.

## ouchy-w12-28, slopes-w12-25 (trolleybus span wires ending in mid-air): fixed

Changes to `pipeline/traffic/build_wires.py`, then `public/data/traffic/wires.json` rebuilt:
- **One-sided wall spans** used to end over the far pair, in mid-air. Now they:
  - get a pole further back on the far side, never on a footway (94 spans); or
  - get a short wall bracket arm, when the far pair is ≤ 7 m from the wall (12 spans); or
  - are dropped, so the pair runs on to the next station (58 spans).
- **Walls are only used where the drawn building stands above the anchor.** Anchors are now checked against `public/data/buildings/footprints.bin.gz` (swissBUILDINGS3D yMax ≥ anchor + 0.4 m). 142 anchors moved to poles. The Ramuz span had been tied to the air above a one-storey building that OSM tags only as `building=yes`.
- **Wall rosettes** (anchor plate plus eye bolt) are drawn at the 818 wall anchors in use. This is a new `rosettes` array in wires.json and in `parseWires` / `buildWireRibbons`.

**Totals:**

| | before | after |
|---|---|---|
| spans | 1144 | 1084 |
| arms | 193 | 228 |
| poles | 891 | 1038 |
| span_unsupported | 15 | 17 |

**Before / after shots:**
- Ouchy: `reports/visual-qa/w12/ouchy/v24-w11-24-catenary-right.png` → `after2/ouchy-w12-28.png`. The spans now end on the facade.
- Ramuz: `reports/visual-qa/w12/slopes/verify/v-slopes-w11-24.png` → `after2/slopes-w12-25.png`, plus `after2/slopes-w12-25-pole.png`, a street view showing the new pole and bracket in place of the dangling wire.

**Validator** re-run after the pole changes: 786 kept, 0 dropped, 275 bays.

## stfrancois-w12-23 (distant wires break up): fixed
In the wire shader (`src/world/traffic/wires.js`, cache key `traffic-wires-v3`):
- **Smooth fade.** The contact wires fade out smoothly with distance (smoothstep over coverage 0.008–0.03) instead of collapsing at 3% coverage. Distant runs stay continuous, faint lines.
- **Thick parts follow the wires.** Spreader bars, arms and rosettes are capped at 2.5× the contact-wire coverage at the same distance, so they fade with their wires instead of floating alone.

Before / after: `reports/visual-qa/w12/stfrancois/verify/v-stfrancois-w11-22.png` → `after2/stfrancois-w12-23.png`. The wires run continuous to the lake.

## flon-w12-15 (Montbenon rear halves on the lawn): not fixed, for roads/terrain
- **What the data says** for the parked row at the inspectors' Montbenon view: `areas.asphalt` from roads covers every footprint sample, and the grass mask is 0 under them.
- **What renders:** green ground over the rear halves. The roads layer's lot paving is drawn but is buried under the terrain surface toward the lawn side.
- **What I tried:** a test build drew traffic bays under every car-park car. They were hidden too, and the ground covered them. I reverted it, so data and budget are unchanged.
- Before / after: `reports/visual-qa/w12/flon/verify/v-flon-w11-15-v-montbenon-carpark-close.png` → `after2/flon-w12-15.png`, which is unchanged.

## oldtown-w12-23 (vans and hatches with opaque black glass, Rue Mercerie)
- Covered by the Part 1 glass work: reflection, interior, frit, and windows on the van rear.
- At the inspectors' teleport (`after2/oldtown-w12-23.png`) no parked car is in frame in the current data, so I couldn't check it at that spot. The Part 1 close-ups show the same car types.

## gare-w12-24, slopes-w12-23, ouchy-w12-26, stfrancois-w12-20, flon-w12-26
These predate round 5. Part 1's `after-close/*` close-ups and `after/*` shots show the new glass, mirrors, grilles and estate/van rears.

## Tests (part 2)
- `node --test test/traffic*.test.js`: 30/30 pass. This includes the new stopped-rider test and the wire pole test after the rebuild.
  - The first rebuild put 18 far-side poles on footways, more than the 1% limit. That was fixed by not using the footway fallback for far-side poles.
- Full `CI=1 npm test`:
  - 335/335 passed after the wire and sim changes.
  - The final re-run after the last sim edit gives 335/338. All three failures are in other owners' areas:
    - `buildings` hiddenBuildings: a gz file read "unexpected end of file" while it was being rewritten;
    - `signs`: 1 wall sign more than 3 m from a wall;
    - `trees`: 1 tree inside a footprint at (679.7, 514.3).
  - None of them touch traffic data or code. Traffic: 30/30.

## Budget (part 2)
- Draw calls: +0.
- Wires: +818 rosettes (plate plus eye bolt, both short ribbons) in the existing single wire mesh. +147 poles in the existing single pole mesh.
- Sim: one grid query per moving car per frame. The sim step timing test still passes. No per-frame allocations were added; the rider-guard boxes and the last-player object no longer allocate.

## For other owners (part 2)
- **roads / terrain** (flon-w12-15): the Montbenon car park (view `v-flon-w11-15-v-montbenon-carpark-close`) is in `areas.asphalt`, but its drape is under the terrain on the lawn side, and the rear halves of the parked row show grass. The lot paving needs to sit on, or above, the terrain across its whole polygon.
- **roads** (network): where two OSM ways run side by side into a merge, for example traffic lanes 3/27 and 1165/866, the lanes overlap. A merge node in the road network, or a slip-lane tag, would let traffic yield properly.

---

# Part 3: traffic through the graded tunnels (oldtown-w12-01)

**Fixed.** This builds on roads Part 3, where `ys` grades were added to the three through-tunnels and `render.json` gained `mouths`.

## Changes
- **Network** (`pipeline/traffic/build_traffic.py`): the bus route node map (`way_nodes`) and the car way filter now skip only `tunnel and not ys`.
  - The Barre, Fraisse and Avenue d'Ouchy tunnel ways become links (1132 → 1135) and carry their `ys` grade. `sim.js` already uses link `ys` for height.
  - Junction connectors at the mouths take the tunnel end's height.
- **Approach heights** (`src/world/traffic/index.js`): the traffic heightfield is now `mouthField(ctx.heightfield, render.mouths)`, imported from `src/world/roads/build.js`.
  - `roads/render.json` is fetched through the same deduped loader the roads layer uses.
  - The sim, the parked-car poses and the bays all use it.
  - Cars on the approach links now follow the surface roads draws, instead of the heightfield cell that climbs the headwall.
  - I chose this over build-time end heights because it is the same function roads uses, so the two can't drift apart.
- **Wires** (`pipeline/traffic/build_wires.py`): the trolleybus pairs used to stop at the mouths, 8.6 m (Barre east) and 11 m (Barre west) above the road, because they took the headwall cell's height. Graded tunnels are now part of the wire network:
  - In the barrel, the contact wire hangs at the lower portal opening (walls `open[1]`) − 0.4 m: Barre 4.6 m, Ouchy 4.08 m, Fraisse 3.57 m.
  - There is a station right at each portal, and none within 2 m of it, so the wire is at tunnel height as it passes under the lintel.
  - Stations in the barrel and at the portals hang from the ceiling on short hangers (`arms`), with no spans or poles; 13 stations.
  - Approach node heights use the same mouth-zone ground as `mouthField`, which the Python mirrors.
  - Report: spans 1084 → 1078, arms 228 → 251, poles 1038 → 1027, pairs 298 → 292 (crossovers included; I did not break that change down further), span_unsupported 17.

## Checks
- **Re-run:** `build_traffic.py`, then `build_wires.py`, then `validate.mjs`.
  - The validator keeps 782 parked cars, with 274 bays and 0 dropped.
  - The earlier 786 was validated against older data from other layers. This run re-validated the 3385 candidates from `build_traffic.py` against the current roads, walls and terrain, and 4 fewer pass.
- **In-page probe** (`views3.json`, first view; it logs `TUNPROBE` in the shot summary): rider near the Barre east mouth, 30 s, 294 samples of every car.
  - Inside the Barre east mouth zone (53 car samples), the highest car body was **+0.07 m** over the portal level. Before, it was up to +5 m: the cars climbing the wall.
  - Car samples inside the barrels: 687.
- **Shots** in `after3/`:
  - `oldtown-w12-01-barre-east.png`, the inspectors' spot (199, −1259.9): cars drive level through the barrel, and the wires enter under the lintel on hangers.
  - `oldtown-w12-01-barre-east-street.png`, `oldtown-w12-01-barre-west.png`.
  - `oldtown-w12-01-ouchy-north.png`: cars come out of the Avenue d'Ouchy tunnel on the road.
  - `oldtown-w12-01-fraisse-north.png`.
  - The before shots are the inspectors' `reports/visual-qa/w12/oldtown/f02-placette-tunnel-east-portal.png` and `p020-placette-du-tunnel-chase.png`.
- **Tests:** `CI=1 node --test test/traffic*.test.js` passes 30/30 after the network, wire and validator re-runs.
- **Budget:** +3 links, 13 hanger arms in the existing arm mesh, −11 poles, −6 spans; draw calls unchanged.

## Notes
- **Fraisse:** the 3.57 m contact height comes from the walls north portal opening of 3.97 m. If walls raises that opening, the wire follows on the next `build_wires.py` run.
- **For walls / robot** (from roads' note): rider and robot collisions inside the barrels aren't from traffic. Cars only need the links.
