# POI QA: rider "ouchy" (lakefront)

Live build https://m4n0x.github.io/lausanne-ride/ (commit 4b8a62b), 1280×720, headless Chromium on the real GPU.
No console errors, page errors, failed requests or `__game.errors` in any run. Frame rate held at the 60 fps cap at
the Château, port, museum and Denantou (84–138 draw calls, up to 2.0 M triangles while standing still; up to about 270
calls in aerials). Performance benchmarks were running on the machine at the same time.

"Should" descriptions of the real places come from general knowledge, not from photos checked side by side.
68 screenshots were taken, slightly over the ~60 budget.

## POIs

### 1. Château d'Ouchy: recognisable
Right place, square tower, steep red-brown roofs, label and place card work. No issue of its own.
Humps in the garden and flat façades are known issues (#2, #4). Shots: ch-02, ch-03, ch-04, ch-05, ch-07.

### 2. Port d'Ouchy: not recognisable as a harbour
The quay shape and breakwaters are there, but there are no boats, pontoons, CGN piers or steamers, and the
photo's boats show on the lake bed. LAC-02, -03, -04, -05, -08, -09. Dock "ouchy" shows its bikes and check-in prompt.
Riding into the water: splash, "Plouf!", respawn on land facing away from the water. That works.

### 3. Musée Olympique: not recognisable
The position and label are right; the building is generic and the park has no terraces. LAC-06, -11, -14.
Dock "musee-olympique" shows its prompt and its spawn is clear of the racks.

### 4. Parc du Denantou: park yes, pavilion no
Dense, pleasant park and the quay ride is smooth. The Thai pavilion does not look Thai. LAC-07, -13, -15.

### Docks and connecting streets
Dock "navigation" (start): LAC-01. Quai d'Ouchy rides well at 25 km/h with no snags. Quai de Belgique: LAC-10.
Lower Avenue d'Ouchy rides well up to 29 km/h: LAC-12.

## Issues (most important first)

| id | severity | owner | where | what's wrong / what it should be | screenshots | suggested fix |
|---|---|---|---|---|---|---|
| LAC-01 | major | docks | -381, 791, h 2.97<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro) | With no key pressed, the bike rolls from the start dock down into the lake. Measured: z 792 at 0 s, 806 at 10 s, 826 at 20 s (4 m/s); by 35 s it had been respawned facing north. Not tested after the intro flyover. Related to known #1, but needs no input. **Should:** A parked rider stays put at the start. | [do-01-navigation-dock](shots/do-01-navigation-dock.png)<br>[do-03-idle-35s](shots/do-03-idle-35s.png) | Hold the bike when stopped with no input, or move the start spawn to flat ground facing north. |
| LAC-02 | major | water | -880, 780, h 5.2<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=-905,430,900,-870,372,780) | The harbour is empty open water: no boats, masts, pontoons or breakwater walkways in the marina, while the minimap shows dense rows of moored boats. **Should:** Ouchy's marina is full of sailing boats on pontoons. | [po-14-marina-aerial](shots/po-14-marina-aerial.png)<br>[po-08-marina-west](shots/po-08-marina-west.png)<br>[po-04-dock-ouchy](shots/po-04-dock-ouchy.png) | Instance low-poly boats and pontoons from OSM man_made=pier and the orthophoto rows. |
| LAC-03 | major | landmarks | -565, 975, h 3.37<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=-560,450,1110,-565,372,985) | The four CGN landing stages (OSM ways 108522506, 963128056, 108522505, 108522477) have no decks or shelters, and there are no steamboats (pier 2 has only the thin plank of LAC-04). The quay wall has a gap with a short ramp that leads into open water. **Should:** CGN piers with shelters and at least one white paddle steamer: the signature view of Ouchy. | [po-05-cgn-piers](shots/po-05-cgn-piers.png)<br>[po-18-cgn-from-quay](shots/po-18-cgn-from-quay.png) | Build the pier decks from the OSM pier polygons (with colliders) and add one or two steamer models. |
| LAC-04 | major | roads | -567, 952, h 3.37<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-564,940,3.37) | Footway 68906789 (on the pier 2 walkway) is drawn as a paper-thin plank on the water and has no solid surface: riding onto it gives "Plouf!" after about 3 m. **Should:** A solid pier you can ride to the end, or no path at all. | [po-19-pier2-start](shots/po-19-pier2-start.png)<br>[po-22-pier2-low](shots/po-22-pier2-low.png) | Treat ways over water as decks (bridge=true with a collider), or drop them. |
| LAC-05 | major | ground-imagery | -700, 800, h 3.14<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=-760,480,880,-706,372,778) | Boats and a whole steamer from the aerial photo show through the water as pale ghost shapes on the lake bed, all along the quay and in the CGN basin. **Should:** Clean lake water; boats are 3D objects on the surface. | [po-01-aerial-sw](shots/po-01-aerial-sw.png)<br>[po-02-aerial-high-n](shots/po-02-aerial-high-n.png)<br>[po-05-cgn-piers](shots/po-05-cgn-piers.png) | Paint lake cells of the orthophoto with a flat lake-bed colour. |
| LAC-06 | major | landmarks | 9, 614, h 0<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=9,668,0) | The Musée Olympique is a generic beige office block with a grid of dark squares and a brown flat roof. No rings, flame, columns or sculptures; a local would not recognise it. **Should:** A long, low white-marble building with its colonnade, rings and flame on the esplanade above terraced gardens. | [mo-01-aerial-s](shots/mo-01-aerial-s.png)<br>[mo-07-terrace](shots/mo-07-terrace.png)<br>[mo-12-terraces-aerial](shots/mo-12-terraces-aerial.png) | Landmark mesh or override: white material, horizontal bands, rings and flame cauldron. |
| LAC-07 | major | landmarks | 521, 893, h 1.57<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=490,893,1.57) | The Thai pavilion is a plain beige stone cottage with an olive gable roof, although the place card promises "an ornate Thai pavilion". **Should:** An open-sided gilded and red sala with tiered pointed roofs. | [de-06-pavilion-from-w](shots/de-06-pavilion-from-w.png)<br>[de-03-pavilion-from-s](shots/de-03-pavilion-from-s.png) | Replace building way 56330438 with a small bespoke pavilion mesh. |
| LAC-08 | minor | roads | -670, 785, h 3.85<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-652,772,3.85) | On Place de la Navigation the railed footbridges span flat dry ground, and one deck with railings runs into the round fountain pool. **Should:** Footbridges cross a water feature and the fountain stays clear of them. | [po-15-navigation-garden](shots/po-15-navigation-garden.png)<br>[po-16-footbridge](shots/po-16-footbridge.png)<br>[po-17-footbridge-ride](shots/po-17-footbridge-ride.png) | Carve the water channel under the bridges, or remove the decks and clip the one crossing the pool. |
| LAC-09 | minor | ground-imagery | -690, 765<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=-720,405,812,-682,374,765) | Stalls, tables and their shadows from the aerial photo are painted flat on Place de la Navigation, so the square looks stained. **Should:** Clean paving with its circular pattern, or real street furniture. | [po-15-navigation-garden](shots/po-15-navigation-garden.png)<br>[po-02-aerial-high-n](shots/po-02-aerial-high-n.png) | Replace the orthophoto with the paving material inside pedestrian-square polygons. |
| LAC-10 | minor | props | -189, 787, h 3.14<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-189,776,3.14) | The Quai de Belgique parapet is a chest-high, opaque, flat grey-brown slab with ragged segment ends. It hides the lake from the saddle. (It does stop the bike.) **Should:** A low stone quay edge or open railing that keeps the lake view. | [qa-06-wall-test](shots/qa-06-wall-test.png)<br>[qa-01-belgique-bench](shots/qa-01-belgique-bench.png)<br>[qa-02-quai-east](shots/qa-02-quai-east.png) | Cap walls facing the lake at about 0.5 m, or use the railing style. |
| LAC-11 | minor | buildings | 10, 640, h 0<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=35,396,668,15,394,635) | Around the museum forecourt the lower walls have zig-zag bottom edges where the ground cuts them, and the small annex looks like a sagging grey box. **Should:** Walls meet a level forecourt in a straight line. | [mo-12-terraces-aerial](shots/mo-12-terraces-aerial.png)<br>[mo-06-ride-north-2](shots/mo-06-ride-north-2.png)<br>[mo-13-base-closeup](shots/mo-13-base-closeup.png) | Flatten terrain under and around the museum footprint. |
| LAC-12 | minor | buildings | -506, 745, h 0<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=-509,377.5,752,-505,377,735) | Lower Avenue d'Ouchy: blank dark slabs stand out from the east façades over the pavement, with gaps behind them, like detached panels. **Should:** Flush ground floors, or shopfronts that read as such. | [av-04-facade-slabs](shots/av-04-facade-slabs.png)<br>[av-01-avenue-ouchy](shots/av-01-avenue-ouchy.png) | Drop or merge ground-level building parts that protrude past the main footprint. |
| LAC-13 | minor | buildings | 566, 1015<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=566,395,1070,566,378,1015) | Tour Haldimand is a smooth cream cylinder with a flat green lid: it reads as a water tank. **Should:** A rough stone mock-medieval ruin tower. | [de-08-tour-haldimand](shots/de-08-tour-haldimand.png) | Special-case the footprint: stone colour, broken or crenellated top. |
| LAC-14 | polish | roads | 20, 640<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=35,396,668,15,394,635) | Park stairs are separate flat slabs with gaps, floating down the slope. **Should:** Solid steps with risers. | [mo-13-base-closeup](shots/mo-13-base-closeup.png) | Extrude each tread down to the ground. |
| LAC-15 | polish | trees | 521, 893, h 4.71<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=545,893,4.71) | Conifers and large trees crowd the Thai pavilion and hide it from the east and from the air. **Should:** The pavilion stands in an open lawn, visible from the paths and the quay. | [de-05-pavilion-from-e](shots/de-05-pavilion-from-e.png)<br>[de-07-pavilion-close](shots/de-07-pavilion-close.png) | Clear trees within about 20 m of the pavilion (as for other landmarks). |

## Known issues seen

| # | Spot | Note |
|---|---|---|
| 1 | start dock (-381, 791, h 2.97) | Faces the lake; see also LAC-01. |
| 2 | Parc Olympique path (9, 697, h 0) | Severe here: mounds across the approach, HUD +65 %, the rider gets off and pushes, one bounce backwards. shots/mo-04, mo-05. |
| 2 | Château garden (-510, 850) | Grass humps around the fountain. shots/ch-04. |
| 4 | Avenue d'Ouchy (-515, 765); museum | Flat window squares. |
| 5 | Quai de Belgique (-189, 787, looking south) | Milky far lake. shots/qa-06. |
| 9 | Quai des Savoyards (-760, 757); Quai Delamuraz (-478, 900) | Also: the waterline is a jagged sawtooth of 2 m triangles, very visible from the saddle. shots/po-09, av-03. |
| 12 | dock ouchy (-606, 810) | A tree trunk fills the right edge of the chase view at spawn. shots/po-04. |
| 14 | Place de la Navigation (-690, 752); Parc Olympique; Denantou lawn | "Off the street". |
| 15 | everywhere on the quays | Box trunks, one canopy shape. |
