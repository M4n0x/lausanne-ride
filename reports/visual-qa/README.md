# Visual QA — "Ça monte" (art direction pass, 2026-12-22)

How this was shot: `node tools/qa-tour.mjs --stage loading|opening|robot|street|aerial [--size 1280x720] [--only a,b]`
(real GPU, ANGLE Metal / Apple M5 Pro, 1920×1080 unless the file name says 1280x720). Retakes and probes:
`node tools/shot.mjs --views reports/visual-qa/views-retake.json --outdir reports/visual-qa/shots/retake`.
Each stage also writes a JSON file (`shots/<stage>.json`) with fps, draw calls, triangles and player/camera pose per shot.

**Caveat:** from about 19:56 to 20:13, the working tree's `src/core/heightfield.js` called a missing
`Heightfield.fromU16`, so the game never reached `ready`. I shot from a frozen copy (`/tmp/qa-snapshot`, the working tree
at about 20:14, with only `fromU16` restored from HEAD). The file has since been fixed in the tree. Flyover frames 00–16 in
`shots/opening-fly-*.png` were overwritten by the snapshot run. All findings come from that snapshot.

Coordinates: local metres, x east, z south, heading in radians clockwise from north.

---

## Top 15 issues (ranked by player impact)

| # | Issue | Owner |
|---|---|---|
| 1 | Spawn faces the lake, so holding W after the flyover ends in "Plouf!" within about 8 s | docks (+ flyover) |
| 2 | Street-level ground forms paved dunes, ramps and sawtooth spikes | ground shader/terrain |
| 3 | The Escaliers du Marché are a crumpled 68 % paved slope, with no steps and no roof | roads/bridges + landmarks |
| 4 | Façades read as cardboard: huge flat window squares, no ground floor, one beige | buildings |
| 5 | The far lake turns milky grey-white, with horizontal stripe moiré in the mid-distance | water |
| 6 | A brown railing/wall ribbon arcs into the sky at the cathedral terrace | props (or roads walls) |
| 7 | Star landmarks (cathedral, Palud fountain, Tour Bel-Air, Rumine) are plain boxes at street level | landmarks |
| 8 | The Alps are low, grey and dull, with little snow and no aerial perspective | horizon |
| 9 | Quays slope into the water like a flooded plaza; no quay walls | water + terrain |
| 10 | A dark navy band across the northern hills shows in the opening frame | horizon |
| 11 | Lamp posts and trees lean with the slope | props, trees |
| 12 | The chase camera clips into dock kiosks and walls; spawns overlap docked bikes | bike-model/camera + docks |
| 13 | Aerial imagery smears vertically on steep slopes (cathedral hill, Flon) | ground shader/terrain |
| 14 | HUD: "Off the street" on named squares, dots over the place card, labels clipped | hud |
| 15 | Trees: box-section trunks, neon-lime canopies from the air, one lollipop shape | trees |

### 1. The first input of the game drowns the player — docks (spawn heading), flyover (landing pose)
- Shots: `shots/opening-landing.png`, `shots/opening-ride-5s.png`, `shots/opening-ride-10s.png`
- Location: dock `navigation` spawn (-381.2, 791.2), heading 2.97 rad (HUD "S 170°").
- What's wrong: after the flyover, the camera lands behind a rider facing the lake, while the objective says "Ride up to the
  Cathédrale". Holding W straight ahead rolls off the quay in about 8 s and shows a full-width "Plouf!" banner. The first
  10 seconds of play are a fail state.
- Fix: set the `navigation` dock spawn heading to roughly north (≈ −0.1 to 0.3 rad, toward Avenue d'Ouchy), or move the spawn so
  the open quay is not straight ahead. The flyover's final swoop already follows the rig pose, so it will follow the new heading.

### 2. "Paved dunes": lumpy, spiky ground everywhere at street level — ground shader/terrain (`condition_corridors`)
- Shots:
  - `shots/street-edge-north-chase.png`: Place du Nord (252, −1294), a 3 m paved wave between buildings.
  - `shots/street-st-francois-chase.png`: (−100, −615, h 1.9), a mounded plaza and a sawtooth bank on the left.
  - `shots/street-chateau-chase.png`: dunes behind the Château dock.
  - `shots/retake/cathedrale-dock-chase.png`: a wavy square in front of the cathedral.
  - `shots/street-edge-east-chase.png` (900, −400): pyramid "teeth".
  - `shots/street-europe-under-grandpont-chase.png` and `shots/retake/flon-spikes-aerial.png`: crystal shards under the
    Grand-Pont.
  - `shots/robot-t30.png` (Av. des Oscherins, −378, 712): dirt mounds beside the path.
  - `shots/retake/edge-east-aerial.png`: zigzag embankments along roads.
- What's wrong: grid cells between corridor-flattened roads and building footprints alternate high and low, which gives
  pyramids, zigzag banks and waves. The paver texture makes them very readable. This is the most widespread "broken"
  impression at street level.
- Fix:
  - Flatten each pedestrian-area or plaza polygon to a smooth fitted plane, not per-cell.
  - Apply a curvature/slope-limited smoothing pass on cells touched by conditioning.
  - Never leave single raised cells between two carved corridors or footprints; fill them to the lower neighbour or blend.
  - Re-run the robot to check that nothing new blocks it.

### 3. The Escaliers du Marché, a named landmark, are a crumpled ramp — roads/bridges (steps), landmarks
- Shots: `shots/street-escaliers-marche-chase.png` (−1.4, −883.5, h 0.6; the HUD shows a **+68 %** grade) and
  `shots/retake/escaliers-aerial.png`.
- What's wrong: there are no steps and no wooden roof. The terrain is folded into a crinkled paved trough between walls, and
  the landmark card even describes "partly roofed in wood".
- Fix:
  - Build stair geometry along the OSM `steps` ways (risers about 0.17 m, ways listed in `roads.json`, `kind: steps`,
    from about (−8, −876) to (45, −934)).
  - Add a simple timber roof (posts and a tiled pitched roof) as a landmark mesh.
  - Flatten the terrain under the stairs to the stair profile.

### 4. Building façades read as cardboard at street level — buildings
- Shots: `shots/street-flon-esplanade-chase.png`, `shots/street-palud-chase.png`, `shots/street-gare-chase.png`,
  `shots/retake/bourg-chase.png`, `shots/robot-t60.png`.
- What's wrong:
  - Windows are flat 2 m+ squares without frames, and are cut in half at building corners.
  - There is no ground-floor band or shopfront, and doors are rare.
  - Every wall is the same beige, so Palud, Bourg and Flon all look alike.
  - From the air this is charming. At bike height it is the dominant "cheap" signal.
- Fix:
  - Snap the window count per façade to the wall length, so no partial windows sit at corners.
  - Use a module of about 1.2 × 1.6 m on a 3.1 m floor pitch, with a thin frame or reveal (a darker inset edge in the shader).
  - Add a 3–4 m ground-floor plinth (a darker stone tint, with wide shopfront glazing where OSM has `shop` / amenity).
  - Hash 3–4 wall tints per building id from the §9 palette (#efe9de, #d9d1c3, #c9c1b0, plus a warm ochre).

### 5. The lake loses its colour beyond about 1 km, and stripes in the mid-distance — water
- Shots: `shots/opening-fly-24.png`, `shots/opening-fly-28.png`, `shots/aerial-north-to-alps.png`,
  `shots/opening-fly-32.png` (stripes).
- What's wrong: the near shore is the deep blue-teal from the brief, but the far lake becomes flat milky grey-white and reads
  as fog or ice. Mid-distance water has regular horizontal banding (aliased ripple normals).
- Fix: clamp the Fresnel/sky-reflection mix so the body tint (#2a6f97) keeps about 40 % weight at grazing angles. Fade the ripple
  normal amplitude by distance (or sample a mip-biased normal) to kill the moiré. Add a slight sun glitter path instead of a
  white wash.

### 6. A floating brown ribbon in the sky at the cathedral terrace — props (barriers/railings) or roads (walls)
- Shots: `shots/street-cathedral-terrace-chase.png` (49, −892, h −1.2), and at ground level in
  `shots/retake/cathedral-terrace-aerial.png`.
- What's wrong: a thick dark-brown railing or wall band climbs from the terrace fence into the sky, tens of metres up.
  It is one of the few truly "broken" floaters, and it sits right at the game's goal.
- Fix: sample the ground height per vertex (not per segment start), and split or skip segments whose height delta is over 2 m
  (cliff edges). Check the terrace retaining wall and fence ways around (30…70, −880…−900).

### 7. The star landmarks don't look like stars up close — landmarks
- Shots: `shots/retake/cathedrale-dock-chase.png`, `shots/aerial-cathedral-spire-s.png`, `shots/street-palud-chase.png`
  (the Fountain of Justice is a grey stub), `shots/street-bel-air-chase.png` (Tour Bel-Air is a generic block),
  `shots/street-riponne-rumine-chase.png` (Rumine is not identifiable).
- What's wrong: the cathedral massing and spire are good from the air. At the door, though, it shows flat molasse slabs with
  no lancet windows, rose window, portal arch or buttress rhythm.
- Fix: add 3–4 signature details per star:
  - Cathedral: lancet-window decals or insets, the south "Portail peint" arch, a rose disc on the south transept, buttress
    fins.
  - Palud: a painted statue on the fountain column, in red, blue and gold.
  - Rumine: arcaded ground floor and a central loggia.

### 8. The Alps across the lake look like grey hills — horizon
- Shots: `shots/opening-fly-20.png`, `shots/aerial-north-to-alps.png`, `shots/opening-landing.png`.
- What's wrong: flat grey shading, very little snow, and no layered haze. The "wow" backdrop (Dents du Midi, Grammont) is
  underwhelming in the flyover and from the quay.
- Fix:
  - Snow by altitude and slope (above about 1700 m on slopes under 40°).
  - Distance-graded blue aerial perspective with 2–3 silhouette layers.
  - A warm rim on sun-facing ridges.
  - Check that the far ring isn't vertically compressed.

### 9. The quays slope into the water like a flooded plaza — water and terrain
- Shots: `shots/retake/ouchy-quay-edge.png` (cam −430, 380, 860 → −470, 374, 800) and `shots/opening-ride-5s.png`.
- What's wrong: paved terrain continues under the water surface, with the paver texture visible through it, and there is no
  quay wall. Ouchy's quays are vertical stone edges.
- Fix: extrude a 1–1.5 m vertical stone wall along the shoreline where the land side is paved, push the terrain at least
  0.5 m below lake level outside it, and keep the foam line at the wall foot.

### 10. A dark navy band across the northern hills — horizon
- Shots: `shots/opening-fly-00.png` (right of centre), `shots/aerial-city-from-lake.png` (upper right) and
  `shots/retake/dark-band-close.png`.
- Proof it is the horizon layer: `shots/retake/dark-band-layers-terrain-buildings-horizon-sky.png` (present) versus
  `…-water-sky.png` (absent).
- What's wrong: a long, nearly black strip roughly 2–3 km north-east (the Vennes/A9 area) reads as a rendering error in the
  first frame of the game.
- Fix: check the far-ring buildings or terrain material in that strip (flipped normals, missing albedo, or a road/tunnel mask
  baked black) and give it ordinary imagery or plaster colour.

### 11. Lamp posts and trees lean on slopes — props, trees
- Shots: `shots/street-petit-chene-first.png` (−347, −420, Rue du Petit-Chêne), with posts leaning 10–15°, and
  `shots/street-navigation-first.png` (a leaning trunk at the right edge).
- Fix: place instances with the up-axis kept vertical and only y sampled from the ground; keep the slope alignment for
  benches only if wanted.

### 12. The camera clips into kiosks and walls; spawns overlap docked bikes — bike-model/camera, docks
- Shots:
  - `shots/retake/cathedrale-dock-chase.png`: the red kiosk fills a third of the screen and the rider sits inside the rack.
  - `shots/street-montbenon-chase.png`: the rider is inside the docked bikes.
  - `shots/street-edge-west-chase.png`: a wall slab covers the right third.
- Fix: sphere-cast the chase camera against the building and prop colliders and pull it in (or fade occluders). Move dock
  `spawn` points about 2.5 m clear of the rack line and kiosk.

### 13. Imagery stretches into vertical smears on steep terrain — ground shader/terrain
- Shots: `shots/retake/cathedral-terrace-aerial.png` (the cathedral hill), `shots/opening-fly-16.png`,
  `shots/street-europe-under-grandpont-chase.png`.
- Fix: switch to triplanar projection above about 35° of slope and blend a molasse rock or wall texture there; dim the
  imagery on vertical faces.

### 14. HUD polish — hud
- Shots:
  - `shots/robot-t15.png`: "Off the str●et", with two minimap or world dots drawn over the place card.
  - `shots/street-chateau-chase.png` and `shots/street-montbenon-chase.png`: "Off the street" at named docks and squares.
  - `shots/street-riponne-rumine-chase.png`: the "Palais de Rumine" label is clipped at the top edge.
  - `shots/street-bel-air-chase.png`: half-transparent labels overlap façades.
- Fix:
  - Put world labels and markers in a layer below the HUD cards.
  - Clamp labels to a safe area.
  - Fall back to the nearest place, square or landmark name within about 40 m before showing "Off the street".

### 15. Trees look toy-like — trees
- Shots: `shots/street-av-ouchy-chase.png` (square box trunks), `shots/street-petit-chene-first.png`,
  `shots/aerial-cathedral-spire-s.png` and `shots/opening-fly-16.png` (neon-lime canopy tops from the air).
- Fix:
  - Use 6–8 sided tapered trunks.
  - Pull the canopy-top highlight toward #5f8f3a / #47732d, which is less saturated in sun.
  - Add 2–3 species shapes (plane, lime, conifer) with ±25 % scale and rotation jitter.
  - Use plane trees on the quays, as the brief asks.

### Also noticed (below the cut)
- The Gare train-shed roof is a large untextured flat grey slab (`shots/opening-fly-12.png`) — buildings.
- `teleport()` can put the bike inside buildings: Rue de Bourg (60, −640) and the cathedral (60, −870) gave interior views
  (`shots/street-rue-de-bourg-first.png`, `shots/street-cathedral-south-portal-chase.png`) — physics. This is a minor issue
  for players, because the menu teleports to docks.
- Château d'Ouchy courtyard (−520, 830): LOD2 parts show dark, unlit undersides overhead
  (`shots/street-ouchy-quay-chase.png`) — buildings.
- Loading screen: the "Ç" cedilla hangs close to the chart's 500 m gridline at 1280×720 (`shots/loading-exit-1280x720.png`)
  — hud (nit).
- Robot seed 1 rode 530 m in 90 s, with 0 problems recorded (`shots/robot.json`).

---

## Quick wins (≤ 10)

1. **docks:** rotate the `navigation` spawn heading toward Avenue d'Ouchy, which fixes #1.
2. **props/trees:** keep instances upright; set only y on slopes (#11).
3. **props/roads:** per-vertex ground sampling plus dropping segments with a height jump over 2 m on railings and walls (#6).
4. **water:** keep the body tint at grazing angles and fade the ripple normals with distance (#5).
5. **hud:** world-label z-index below the cards, a safe-area clamp, and a place-name fallback before "Off the street" (#14).
6. **buildings:** hash 3–4 wall tints by id and add a darker ground-floor plinth band, all in the shader (#4).
7. **buildings:** snap the window count per wall and shrink the window module (#4).
8. **docks:** offset spawn points about 2.5 m clear of the racks and kiosk (#12).
9. **bike-model/camera:** a simple raycast push-in for the chase camera against building colliders (#12).
10. **horizon:** fix the material on the dark far strip (#10).

## What already looks great — don't break it

- **Loading screen** (`shots/loading-mid.png`): the Swiss-poster type, the Ouchy→Cathédrale elevation profile filling in red,
  and the controls strip. It is beautiful and on-brief.
- **HUD** (`shots/opening-landing.png`, `shots/street-palud-chase-1280x720.png`): crisp black-on-off-white cards with one red
  accent, legible at 1280×720 and 1920×1080, and a minimap with real imagery.
- **Flyover composition** (`shots/opening-fly-04.png`, `-20.png`, `-32.png`, `-36.png`): the roofscape, terracotta roofs, warm
  late-afternoon sun and long shadows. The top-down near-shore water with foam is lovely.
- **Grand-Pont arches** from the Flon (`shots/retake/flon-spikes-aerial.png`) and the cathedral massing and spires from the air.
- **Bike and rider model** (helmet, backpack, rear rack and light) and the **dock hardware** (kiosk, bikes): clean and
  readable.
- **Roads** (`shots/street-pont-chauderon-first.png`, `shots/street-navigation-first.png`): warm asphalt, crisp dashed
  markings and pavers on pedestrian zones.
- **Olympic park** (`shots/street-olympic-park-chase.png`): grass, paths and mixed trees feel right.

## Performance (real GPU, vsync-capped at 60 fps; every view held 59–61 fps)

| view | calls | triangles |
|---|---|---|
| flyover t=0 (lake → city) | 126 | 1.63 M |
| flyover t=20 (cathedral orbit) | 131 | 1.97 M |
| city from lake (aerial) | 133 | 1.54 M |
| cathedral spire, north | 135 | 2.07 M |
| Riponne / Rumine, first person (heaviest) | 164 | 2.40 M |
| Bel-Air, first person | 144 | 2.22 M |
| Avenue d'Ouchy, first person | 136 | 2.05 M |
| landing at the Navigation dock | 69 | 0.81 M |

An earlier run on the pre-snapshot tree showed 288 calls at flyover t=0; the perf work since then has roughly halved draw
calls. Frame-time headroom can't be read here because of vsync.
