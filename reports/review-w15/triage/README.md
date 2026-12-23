# Triage of the w13 road inspection on the frozen w14 build

**141 of the 183 findings are still open, 31 are fixed and 11 could not be reproduced.** The open ones come down to 20 causes. "Open" includes findings that are partly fixed.

| Status | Findings | High / medium / low |
|---|---|---|
| Fixed | 31 | 17 / 10 / 4 |
| Open | 141 | 73 / 54 / 14 |
| Not reproducible, or not a defect | 11 | 2 / 6 / 3 |

I compared the w13 picture and a new one from the same place for every finding (405 views, plus 4 extra), and read the code for most causes. IDs are written without `-w13-`, so `flon-06` is `flon-w13-06`. Places are (x, z, heading).

## Root causes, most noticeable first

| # | Cause | Findings | Two places | Change in | Fix | Risk |
|---|---|---|---|---|---|---|
| 1 | **Terrain mesh pokes through the road ribbon (pale, green or cobble patches on the asphalt)** (high) | 7: flon-06, oldtown-04, flon-27, ouchy-28, gare-19, flon-03, stfrancois-11 | Rue du Petit-Chêne (-363.5, -570.8, -1.127); Rue Pierre-Viret (new) (51.3, -849.7, 2.229) | `src/world/roads/build.js`, `src/world/roads/index.js`, `pipeline/terrain/condition_corridors.py`, `src/world/metro/structures.js` | Split ribbon triangles on the 2 m terrain grid lines and use max(ribbon, terrain) at the new points, or lower terrain vertices under carriageways after the bake. Add a test on the area more than 4 cm below the terrain. At Rue de Genève, drop the 2.9 m tram slab (structures.js:498) where the rails run in a street. | Medium: more triangles (budget 680k) or a terrain bake; riding height must stay equal to the drawn surface. |
| 2 | **Retaining walls: saw-tooth ground, wedges, unwalled cliffs, double or slit parapets** (high) | 20: flon-02, flon-07, ouchy-05, slopes-05, stfrancois-04, stfrancois-08, oldtown-14, gare-15, oldtown-03, ouchy-07, slopes-01, gare-11, flon-16, ouchy-27, ouchy-18, ouchy-24, gare-05, oldtown-01, flon-04, stfrancois-05 | Place de l'Europe (-296.2, -763.7, 0.277); Avenue d'Ouchy underpass (-96.8, -103.7, 0.828) | `src/world/walls/*`, `src/world/terrain/geometry.js`, `pipeline/walls/build.py` | Left to the walls fixer. Please include the tunnel abutment wedges and Mon-Repos east, which is worse than in w13. | Known to the walls fixer. |
| 3 | **Tall blank plinths where the street falls along a façade** (high) | 2: flon-13, slopes-13 | Rue de Genève (-429.3, -857.6, 1.922); Avenue du Rond-Point (-469, -141.9, 1.671) | `pipeline/buildings/build.py (facade_attrs, base_up, about 1564-1573)` | Step the ground floor along the façade, or draw basement windows, garage doors or a stone band below the base when the drop exceeds about 2.5 m. | Medium: full building rebuild (about 7 min) and collider restore; shop positions move with the base. |
| 4 | **Historic buildings drawn as windowless stone blocks** (high) | 3: oldtown-10, slopes-11, ouchy-11 | Place de la Cathédrale, Ancien Évêché (132.9, -832.1, -2.203); Avenue de Montchoisi (301.8, 384.9, -1.195) | `pipeline/buildings/build.py (about 1512-1522 and 2206-2207)` | Keep K_STONE for churches, chapels, towers and the cathedral. Give the other oldstone buildings K_WALL_WIN with F_STONE, and let facade_details handle them. | Medium: full rebuild and collider restore; check the hero and landmark buildings afterwards. |
| 5 | **Footways that run into buildings, parapets, water or unfenced roofs** (high) | 8: ouchy-10, slopes-07, oldtown-02, flon-09, oldtown-22, oldtown-05, slopes-06, ouchy-02 | Débarcadère, way 1554168053 (-503.9, 1032.3, 0.529); Passage de l'Hôtel de Ville (-81.1, -845.3, 0.983) | `pipeline/roads/build_roads.py (build_areas trim)`, `public/data/roads/render.json`, `reports/buildings-fix/exclude-ways.json` | Cut ways at the façade, drop door stubs and indoor stretches from drawing, spawning and robot routes, open passages tagged as such, add a railing to roof decks, and give way 68906789 a pontoon or drop it. | Medium: changes the way graph used by people and the robot. Re-run both tests. |
| 6 | **Ground humps, pits and drops without a wall next to façades and paths** (high) | 13: flon-08, slopes-09, gare-17, oldtown-19, ouchy-17, ouchy-06, slopes-04, gare-10, oldtown-12, stfrancois-17, stfrancois-14, stfrancois-06, stfrancois-07 | Ruelle du Grand-Pont (-203.8, -749.8, -2.301); Place de la Cathédrale terrace (57.7, -926.4, -3.123) | `pipeline/terrain/condition_corridors.py`, `pipeline/terrain/surface_polish.py`, `public/data/buildings/roofways.json` | Clamp ground within 2-3 m of a façade to the street or door level, fill closed pits below path level, and add a wall where a real drop remains. Mon-Repos roof park: build the deck on building 1012 and drop its 8 m² shaft. | High: full terrain bake, and it interacts with walls. Do it after the walls fixer lands. |
| 7 | **Street surface too narrow, wrong or cut by a junction disc** (medium) | 5: stfrancois-24, flon-22, flon-25, slopes-24, flon-18 | Rue Marterey (344.1, -706.9, -2.341); Rue du Petit-Chêne (-251.2, -550.9, 1.592) | `pipeline/roads/build_roads.py (build_areas, motor)`, `src/world/roads/build.js (disc, about 1360-1372)` | Do not subtract a cobbled street's own ribbon from its fill, so the setts reach the façades. Give the disc the material and wear of the widest way. Use straight setts on Pont Chauderon's pavements. Check the real surface of upper Petit-Chêne before changing it. | Low to medium: roads data rebuild only. |
| 8 | **Floating roof slabs, shards and skinny building parts** (high) | 12: flon-05, gare-02, flon-11, gare-13, oldtown-08, oldtown-09, ouchy-03, ouchy-04, stfrancois-12, slopes-18, slopes-12, slopes-30 | Rue Pierre-Viret (51.3, -849.7, 2.229); Avenue de la Gare (-156, -335, -1.46) | `pipeline/buildings/build.py (roof-wing posts about 2547-2600, floor_skirts)` | Drop roof components that touch no wall and are small or under 0.5 m wide. Give large ones a fascia and posts to the ground. Merge parts under about 12 m² that are taller than 3 storeys into the neighbour. | Medium: a size rule can remove real canopies. Review the list of dropped parts. |
| 9 | **Overlapping or torn LOD2 building parts** (high) | 8: stfrancois-10, stfrancois-09, stfrancois-13, oldtown-07, gare-12, slopes-14, oldtown-31, gare-04 | Rue Saint-Martin (174.2, -744.5, 2.096); Rue Caroline (356.3, -778.5, -1.92) | `pipeline/buildings/build.py` | Remove wall faces that lie inside or on another part, and wall triangles with an edge under 0.3 m or a lean above 5°. Patch the rest by building id. | Medium: faces removed wrongly leave holes. Compare open-edge counts. |
| 10 | **Props in the way or with a broken face** (high) | 9: gare-07, flon-10, ouchy-13, flon-21, ouchy-30, stfrancois-23, gare-20, oldtown-18, ouchy-35 | Place de la Gare (-433.8, -364.6, 1.171); Esplanade de Montbenon (-453.6, -678.6, -3.007) | `pipeline/props/build.py`, `src/world/props/geometry.js:256 and :289` | Give untagged plaza walls seat height (about 0.45 m) instead of 1.4 m. Test fountains against ways, and benches and café tables against the full path width. Put shelters and racks on a pad. Make the pedestrian signal's black box thinner (z-fight). Swap the x signs of the parking meter's P. | Low: props rebuild and a small geometry change. |
| 11 | **Pale "sand" ground, bare quays and grass over paving** (medium) | 11: ouchy-29, slopes-15, oldtown-21, gare-23, ouchy-26, ouchy-19, ouchy-36, stfrancois-27, flon-23, ouchy-37, slopes-22 | Quai de la Nautique (-885.6, 725.3, -1.925); Rue du Bugnon campus (586, -1261.1, 1.654) | `src/world/terrain/ground-shader.js (about 338-375)`, `src/world/water/quays.js`, `pipeline/roads/build_roads.py (areas)` | Add area polygons (asphalt, slabs or gravel) for quays, campus yards and Cap de Vaudaire. Darken and texture the bright concrete class. Mask grass inside paved polygons. | Low to medium: shader change affects the whole city. Check it in sun and in shade. |
| 12 | **Doors stamped over windows** (medium) | 4: gare-08, ouchy-23, flon-29, slopes-17 | Chemin des Magnolias (288.2, -491, 1.388); Rue du Lac (-642.6, 662.2, 2.076) | `pipeline/buildings/build.py (1697-1715)`, `src/world/buildings/details.js (doorGeometry)` | Put the door in the centre of a bay and blank that ground-floor window, or require a pier of at least 1.5 m. Add panels to the plain door. | Low to medium: buildings rebuild; façade flags need one free bit. |
| 13 | **Cobbles and slabs climbing steep banks** (medium) | 1: gare-22 | Avenue William-Fraisse (-583.4, -413.8, 1.889); Below Place de la Cathédrale (4.8, -888.8, 2.12) | `pipeline/roads/build_roads.py (build_areas)` | Drop fill triangles steeper than about 25° unless they touch the way's own ribbon. | Low: roads data rebuild. Real steep cobbled lanes keep their ribbon. |
| 14 | **Stairs across footpaths, hovering or misaligned** (medium) | 6: slopes-08, gare-18, ouchy-21, ouchy-08, slopes-27, ouchy-25 | Parc de Milan (-861.2, -28.3, -2.286); Chemin des Epinettes (-846.9, -358.4, 1.816) | `src/world/roads/build.js (fitFootways, stairs)` | Cut stair flights against footways as well as carriageways, align the end treads with the joining path, and close the underside. | Medium: walkers stand on these treads (people test). |
| 15 | **Trees through roofs, awnings and paths; bare hedge cores** (medium) | 7: gare-14, ouchy-16, slopes-23, ouchy-31, oldtown-24, flon-30, slopes-28 | Avenue d'Ouchy, Le Sémaphore (-56.8, -210, -2.915); Chemin de Roseneck (-406.1, 508.6, 1.839) | `pipeline/trees/build.mjs`, `src/world/trees/*` | Reject or shift trunks within 0.6 m of a roof edge, awning, lamp or path centre. Texture and darken the hedge core and hide it near the camera. Seat pit rings on the slope. | Low: tree data rebuild; surveyed trees may move by up to about 1 m. |
| 16 | **Shopfronts buried, cut or blank side walls** (medium) | 6: ouchy-09, ouchy-22, stfrancois-20, stfrancois-25, slopes-20, ouchy-34 | Parc Olympique (19.2, 705.8, 0.95); Rue Mercerie (82.7, -815.8, 1.406) | `pipeline/buildings/build.py`, `src/world/buildings/details.js` | Skip shopfront bays whose base is below ground, step awnings with the slope, and add a few windows or a texture on blank side walls. | Medium: same rebuild as the plinth fix, so do them together. |
| 17 | **Hero building leftovers** (medium) | 6: stfrancois-03, ouchy-20, flon-17, stfrancois-18, oldtown-17, oldtown-28 | Place Saint-François, UBS (-89.5, -578, -1.32); Esplanade de Montbenon, Casino (-794.5, -704.8, 0.197) | `pipeline/hero-stfrancois/*`, `src/world/hero-lakeside/museum.js`, `src/world/hero-palud/rumine.js`, `pipeline/buildings/build.py (Casino)` | Remove the floating discs and stone fin at UBS, the windowed wall in front of the Casino and the tile slivers on the church. Texture Rumine's left dome, and make the museum entrance glass reflect. | Low: local changes. |
| 18 | **Street markings crossing kerbs, gutters and islands** (low) | 4: ouchy-14, slopes-16, oldtown-30, gare-25 | Place du Tunnel (59.5, -1192.7, 0.743); Rue du Liseron (-531.5, 662.4, 1.785) | `pipeline/roads/markings.py (555-588)`, `src/world/roads/index.js (202-229)` | Clip zebras to the carriageway minus islands, limit car-park zebras to the aisle, take gutters into account for ZONE 30, and draw no tar cracks on slabs. | Low. |
| 19 | **Building passages and galleries without detail** (low) | 3: flon-24, stfrancois-19, flon-14 | Voie du Chariot (-684.4, -866.6, -1.209); Galerie Saint-François (74.3, -623.3, -2.884) | `pipeline/buildings/build.py`, `src/world/buildings/*` | Add a ceiling light row, a wall band and shop glazing in the galleries. | Low. |
| 20 | **Print on people, walkers on banks, small rider and car model faults** (medium) | 6: oldtown-13, flon-26, flon-28, ouchy-38, ouchy-32, stfrancois-22 | Avenue d'Ouchy, Jordils stop (-216.7, 21.7, 0.585); Rue du Petit-Chêne (-333.5, -550.1, 1.824) | `src/world/people/material.js (334-344)`, `src/world/people/crowd.js`, `src/player/bike-model.js`, `src/world/traffic/models.js` | Limit the print to the torso and sleeves above the waist. Drop walk edges on banks steeper than about 30° across the path. Tighten the backpack strap, and smooth the car normals. | Low: the print is a one-line shader condition. |

### Why each one happens

1. Confirmed by ray probe at Petit-Chêne, Charmettes, Grand-Pont, Riponne, Viret, Bessières and Jurigoz: the terrain lies in front of the ribbon exactly inside the patch. City-wide, 8,460 m² of asphalt is more than 4 cm under the terrain and 1,610 m² more than 8 cm, in 233 cells of 15 m. Place de l'Europe and Rôtillon were not confirmed by probe.
2. Known cause: the 2 m grid cannot follow a diagonal wall line.
3. With more than 1 m of fall, the ground floor starts at the highest street point and all wall below it is blank. It also shows on Petit-Chêne, Couvaloup and Avenue Mon-Repos.
4. Any named building with historic=* becomes oldstone, and oldstone walls use a shader kind that has no windows.
5. The trim only stops the paint when the end node is more than 0.2 m inside an OSM footprint. The way itself stays rideable.
6. The surveyed ground is smoothed on a 2 m grid with no building or wall edge in it. The wall data has no wall near Ruelle du Grand-Pont or Métairie.
7. Rue Marterey counts as residential, so the fill is cut back 2.5 m from its own 4 m ribbon. Discs are drawn per material on top of paved ways.
8. The LOD2 roofs are taken as they are. Nothing filters detached or sliver parts.
9. Neighbouring parts share coplanar walls, and some source triangles are slivers.
10. The stone blocks at the station are entries 41-48 of props.json "walls", all 1.4 m high. Fountains are never checked against paths, and benches only against the nearest one.
11. Where there is no surface polygon, the shader falls back to the bright aerial-photo colour class.
12. A 1.3 m door goes on the pier between two windows with only a bay-width check. Upper windows cut by overlapping volumes (slopes-w13-17) need the part cleanup as well.
13. The fill reaches 9-14 m from the way with no slope test. It is also part of oldtown-w13-01 and stfrancois-w13-17.
14. fitFootways only cuts against carriageways, and treads take the highest ground across the flight.
15. Placement tests footprints, not eaves and awnings. The hedge core is a smooth plain shell. Cause taken from the pictures, code only partly read.
16. Ground-floor bays follow one level per façade. Causes of the single fixture clips were not traced.
17. Separate local model errors, not traced to a line.
18. The ZONE 30 stencils that look upside down face oncoming traffic, which is correct. Only the overlap is real.
19. The passages are plain cut-outs with one wall material.
20. The print applies to every cloth region except the legs, so it covers hips, caps and backpacks.

## Single places worth fixing on the main routes

| Place | (x, z, heading) | Problem | Finding |
|---|---|---|---|
| Place de la Gare, north side | (-433.8, -364.6, 1.171) | Stone blocks 1.4 m high in front of the shops and at the foot of Petit-Chêne | gare-07 |
| Rue Pierre-Viret | (51.3, -849.7, 2.229) | Cobble patch across the uphill lane, and a concrete beam floating above | new, oldtown-08 |
| Rue du Grand-Pont, north end | (-283.4, -825.7, -0.644) | Kite-shaped pale patch in the lane; a white dash over the yellow line | new |
| Rue de Genève | (-429.3, -857.6, 1.922) | Pale tram slab lying across the lane, then a long blank wall | flon-13 |
| Place Saint-François, UBS | (-89.5, -578, -1.32) | Stone discs in the air and a stone fin | stfrancois-03 |
| Avenue de la Gare | (-156, -335, -1.46) | Blank grey block floating across the street | gare-13 |
| Rue Saint-Martin | (174.2, -744.5, 2.096) | White diagonal fan across a façade | stfrancois-09 |
| Avenue d'Ouchy underpass | (-96.8, -103.7, 0.828) | Crumpled wedges on both sides of the tunnel mouth | slopes-01 |
| Avenue d'Ouchy, Le Sémaphore | (-56.8, -210, -2.915) | Tree through the awning | gare-14 |
| Passage de l'Hôtel de Ville | (-81.1, -845.3, 0.983) | Exit half closed by a grey wall | oldtown-22 |
| Esplanade de Montbenon | (-453.6, -678.6, -3.007) | Fountain trough across the path | flon-10 |

## New or worse since w13

- **Patches on the asphalt:** Rue Pierre-Viret, Rue du Grand-Pont and Quai Jurigoz (85.6, 101.8, -0.87) had none in w13. All three have the cause of row 1. Wave 14 changed street and bridge heights, which is the likely trigger; I did not test that.
- **Mon-Repos, east wall** (690, -559.5, 1.878): the green saw-teeth are larger than in w13. This belongs to the walls fixer.

## What I did not check

- People and traffic move, so stills only show one moment. The findings about walkers passing through things, the skirt and the shoulder strap were simply not visible this time.
- Findings with several examples were checked at two or three of them, not all.
- I looked at the pictures only as side-by-side sheets, with crops where needed. No photo comparison, no robot run, no tests, no benchmark, no night or rain views.
- None of the suggested fixes has been tried. The causes of rows 2, 15, 16, 17 and 19 come mostly from the pictures and earlier reports, not from tracing code.
- The ribbon measurement uses the committed w14 code, computed without a browser. It does not include the depth offset that hides the first few centimetres, so the visible area is smaller than 8,460 m².

## Files here

- `open.json`: the causes in machine-readable form. `report.py` holds every judgment and rebuilds this page together with `tail.md`.
- `sheets/`: before and now pairs, 10 per sheet. `now/`: single pictures. Together they are about 80 MB, so leave them out of the commit.
- `probe.mjs`: names the mesh under a screen point. `poke.mjs`: measures ribbon area under the terrain.


## Status lists

- **Fixed:** slopes-10, flon-01, stfrancois-01, stfrancois-15, ouchy-12, flon-19, slopes-19, oldtown-27, stfrancois-16, slopes-02, oldtown-11, flon-15, gare-01, stfrancois-02, gare-21, flon-20, oldtown-26, slopes-21, gare-26, slopes-29, gare-09, flon-12, oldtown-15, stfrancois-26, gare-03, oldtown-16, oldtown-20, ouchy-01, gare-16, ouchy-15, slopes-03
- **Not reproducible, or not a defect:** slopes-26, oldtown-23, oldtown-06, gare-06, slopes-25, stfrancois-21, gare-24, oldtown-25, ouchy-33, gare-27, oldtown-29
