# POI QA — rider "flon"

Live build https://m4n0x.github.io/lausanne-ride/, 1280×720, real GPU, 2026-12-22.

**The live site was redeployed during this run** (Pages `last-modified` 20:38:36 CET), from 4b8a62b to **8910aab** ("Wave 4b").
Screenshots `gp-*` and `fl-01`…`fl-11` show 4b8a62b; all others show 8910aab. FLON-02, 03, 07 and 16, first seen on the old build, were re-checked on 8910aab
(`v2-*` shots, `p12.log`, `p13.log`). Numbers quoted are from 8910aab except where marked.
Commit 8910aab also picked up some of my early working files in `shots/` (`drive.mjs`, `p1`-`p3.json`, `roads.json`, `bridges.json`); the two data copies can be dropped from git.
Rides were driven by real bike physics through `player.inputOverride`, steering to waypoints (`shots/drive.mjs`, plans `shots/p*.json`).
Repro URLs use the documented `spawn` / `cam` flags; I reproduced with `teleport()` / `setCamera()` and did not open each URL itself.
I took about 105 screenshots, over the ~60 budget.

## Per POI

### 1. Grand-Pont — recognisable arches, but both ends and the side walls are broken
The deck rides end to end, side railings hold, and Rue Centrale passes cleanly under the arch.
Issues: FLON-02, 03, 07, 16, 17.

### 2. Le Flon — warehouse layout reads from the air; a crater and a trench break the ground
Voie du Chariot's centreline rode 8/8 waypoints without stopping; Esplanade du Flon and its fountain look fine.
Issues: FLON-01, 05, 08, 14.

### 3. Tour Bel-Air — right place, right silhouette (stepped base and tower)
Façades are the same beige grid as the neighbours (known #4 / #7). Issues: FLON-10, 11.

### 4. Pont Chauderon — deck rides cleanly, but it is not the real bridge
Rue de Genève underneath rode without trouble. Issues: FLON-04, 06, 13.

### 5. Esplanade de Montbenon — park, paths and lake view work well
Issues: FLON-09, 18.

### Docks
- `flon`: check-in prompt shows; spawn clear.
- `esplanade-flon` ("Les Halles"): check-in prompt shows; spawn clear, beside the rack.
- `bel-air`: check-in works visually; spawn is tight against a building wall (known #12).
- `chauderon`, `montbenon`: see FLON-15.

## Ranked issues

| id | severity | owner | where | what's wrong / what it should be | screenshot | suggested fix |
|---|---|---|---|---|---|---|
| FLON-01 | blocker | terrain | -384, -764, h -1.11<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-384,-764,-1.11) | A 5 m crater in the middle of Le Flon, beside Voie du Chariot (HUD: Passage de l'Entrepôt-Fédéral). Ground is 474.7-475.7 m around (-394,-770) against 479.4 m around it, and its edge puts a 2 m dip across the Voie du Chariot centreline. Riding in, the bike ends up walking at +68 %, 0 km/h, and cannot get out forwards (reverse and R not tried). The valley floor should be flat. | [fl-03-centre.png](shots/fl-03-centre.png)<br>[fl-14-passage-aerial.png](shots/fl-14-passage-aerial.png)<br>[fl-13-passage-pit.png](shots/fl-13-passage-pit.png) | Fill or clamp the DTM cells around (-394,-770) to street level (~479.4). |
| FLON-02 | major | bridges | -274, -814, h 2.55<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-274,-814,2.55) | Grand-Pont NW join: a 1.02 m vertical step between terrain (491.3 m) and deck (492.35 m) at (-259.5,-792.5), above the 0.6 m step-up limit. Riding SE the bike is snapped onto the deck by the physics recovery (recovered 0 → 1). Around it: tilted paver slabs over the road and a zebra crossing in pieces. Should be a flush join. | [v2-02-nw-join.png](shots/v2-02-nw-join.png)<br>[gp-12-nw-join.png](shots/gp-12-nw-join.png)<br>[gp-18-nw-approach.png](shots/gp-18-nw-approach.png) | Ramp the approach terrain up to deck height over 10-15 m, or extend the deck to meet it. |
| FLON-03 | major | terrain | -182, -676, h 2.51<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-182,-676,2.51) | Grand-Pont SE end: from the deck (492.36 m) the road dips to 492.0 m at (-175,-667), humps to 493.5 m at (-161,-649) and falls back to 492.4 m at (-140,-621), with ragged paver banks on both sides (on the previous build the peak was 494.1 m, +11 %). Rue du Grand-Pont should run almost level into Saint-François. | [v2-03-se-hump.png](shots/v2-03-se-hump.png)<br>[gp-17-se-1.png](shots/gp-17-se-1.png) | Condition the corridor to interpolate deck height to the Saint-François end. |
| FLON-04 | major | terrain | -716, -1008, h -2.72<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-716,-1008,-2.72) | Pont Chauderon north join: a rounded paver mound covers the road at (-718,-1004). The road drops 2.3 m in 17 m (492.1 → 489.8 m), the HUD reads +18 %, and the bike rides over the lumps. Place Chauderon should meet the deck flat. | [pc-01-north-join.png](shots/pc-01-north-join.png)<br>[pc-10-north-join-side.png](shots/pc-10-north-join-side.png) | Flatten terrain under the approach ways (ids 435635575, 8019915) to the deck end height. |
| FLON-05 | major | terrain | -299, -712, h 0.9<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-299,-712,0.9) | Place de l'Europe: where a square is expected there is a grassy trench with mounds, 477.1 m at (-293,-715) against 479.8 m beside it (+11 % grade). The aerial photo shows some green here, so part may be real planting; the 2.7 m trench does not read as a square. | [fl-10-europe-3.png](shots/fl-10-europe-3.png)<br>[fl-15-europe-trench.png](shots/fl-15-europe-trench.png) | Flatten the pedestrian area to one fitted plane. |
| FLON-06 | major | bridges | -768, -905<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=-870,520,-960,-765,478,-900) | Pont Chauderon is a flat slab on plain rectangular pillars. The real bridge (1904-05) has 6 arches and 4 obelisks, and the game's own card calls it "a long arched bridge". A local would not recognise it. | [pc-06-aerial-west.png](shots/pc-06-aerial-west.png)<br>[pc-07-rue-geneve-below.png](shots/pc-07-rue-geneve-below.png) | Give it the arch style already used for Grand-Pont (6 spans) and add 4 obelisks at the ends. |
| FLON-07 | major | bridges | -215, -728<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=-168,488,-712,-215,485,-728) | Grand-Pont side walls have rectangular openings above the piers (sky and buildings show through), jagged slivers along the arch curves, and piers that look like separate lighter boxes. Should be continuous masonry. | [v2-07-arches-east.png](shots/v2-07-arches-east.png)<br>[v2-07-arches-west.png](shots/v2-07-arches-west.png)<br>[gp-13-se-join-low.png](shots/gp-13-se-join-low.png) | Close the spandrel faces between adjacent arch segments and share pier/wall vertices. |
| FLON-08 | major | bridges | -181, -671.6, h -2<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-181,-671.6,-2) | Passerelle du Grand-Pont (footbridge, way 44613019) dead-ends: riding its own centreline from the Grand-Pont end, the bike stops at (-252.4,-677.7) on the deck against a "building" collider, 28 m short of the far end. Ride log in shots/p11.json; no dedicated screenshot (gp-06 shows the footbridge and tower). | [gp-06-side-sw.png](shots/gp-06-side-sw.png) | Skip building colliders that overlap this deck, or cut a passage through the tower. |
| FLON-09 | minor | roads | -552, -700, h 3.14<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-552,-700,3.14) | Montbenon, stairs in front of the Palais de Justice: a rumpled paved mound, with step risers floating as a row of black triangles. | [mb-06-fp-s-lake.png](shots/mb-06-fp-s-lake.png)<br>[mb-05-fp-n.png](shots/mb-05-fp-n.png) | Flatten terrain to the stair profile and close the riser sides. |
| FLON-10 | minor | terrain | -345, -873, h -2.15<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-345,-873,-2.15) | Foot of Tour Bel-Air (Terrasse Jean-Monnet): the ground falls about 4 m in a few metres near (-352,-867) (492.2 → 488.0 m) and the bike rides straight down it. The chase camera then fills with wall (known #12). | [ba-04-tower-foot.png](shots/ba-04-tower-foot.png)<br>[ba-05-fp-up.png](shots/ba-05-fp-up.png) | Retaining wall or real steps at the terrace edge. |
| FLON-11 | minor | trees | -350, -848<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=-340,500,-830,-356,488,-852) | A tree canopy pokes through the roof of the low building at (-350,-848). The rider can also go under that roof (no building collider there) and sees a brown slab overhead with a tree inside. | [ba-11-tree-roof.png](shots/ba-11-tree-roof.png)<br>[ba-05-fp-up.png](shots/ba-05-fp-up.png) | Drop trees inside building footprints; check this footprint's collider. |
| FLON-12 | minor | roads | -364, -896, h -1<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-364,-896,-1) | Torn asphalt: road ribbons and paved areas cut into each other with jagged dark patches, on Rue des Terreaux near (-385,-910) and on Voie du Chariot at (-600,-832). | [ba-02-terreaux-2.png](shots/ba-02-terreaux-2.png)<br>[fl-05-chariot-from-w.png](shots/fl-05-chariot-from-w.png) | Clip area polygons against road ribbons, or lift roads a few cm with polygonOffset. |
| FLON-13 | minor | roads | -819, -798, h -2.69<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-819,-798,-2.69) | South of Pont Chauderon (Avenue Louis-Ruchonnet, about (-828,-780)) the zebra crossing is broken into fragments. | [pc-02-deck-6.png](shots/pc-02-deck-6.png) | Drape markings on the final road surface, subdivided on slopes. |
| FLON-14 | minor | landmarks | -290, -715<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=-290,530,-640,-275,480,-715) | No M2/LEB station at Flon / Place de l'Europe: I saw no entrance, pavilion or sign. It is the main thing a local expects here. | [fl-08-europe-aerial.png](shots/fl-08-europe-aerial.png)<br>[fl-09-dock-flon.png](shots/fl-09-dock-flon.png) | Add a simple station pavilion with an M sign. |
| FLON-15 | minor | docks | -650, -1020, h -1.23<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=dock:chauderon) | Chauderon dock stands on grass under a tree row, with canopies filling the top of the chase view. Montbenon dock (-613,-669) also sits on a grass slope under trees. | [pc-09-dock-chauderon.png](shots/pc-09-dock-chauderon.png)<br>[mb-01-dock.png](shots/mb-01-dock.png) | Move both docks onto paving, clear of canopies. |
| FLON-16 | polish | roads | -222, -737<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=-222,540,-724,-224,492,-740) | Grand-Pont deck edge: a small notch in the asphalt mid-span (about (-218,-732)) and ragged paver patches beside it. The previous build had a clear torn seam here; it is mostly fixed. | [v2-09-deck-top.png](shots/v2-09-deck-top.png) | Merge ways 5118832 and 1288554698 into one ribbon. |
| FLON-17 | polish | bridges | -190, -688, h -0.58<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-190,-688,-0.58) | Grand-Pont has plain solid slab parapets and no lamp posts on the deck. From memory the real bridge has an openwork railing and lamps: check a photo first. | [gp-02-deck-3.png](shots/gp-02-deck-3.png) | Instance a thin railing and lamp posts along the deck. |
| FLON-18 | polish | landmarks | -552, -686<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=-550,545,-590,-552,488,-690) | The Palais de Justice reads as a generic window block (no pediment or columns), and I saw no label for the Casino de Montbenon. | [mb-07-aerial-s.png](shots/mb-07-aerial-s.png) | Add a pediment/portico detail and a Casino label. |

## Known issues seen
- #2 dunes/spikes: (-262,-797), Place Bel-Air (-331,-878), pyramids along the Grand-Pont abutment (-240,-745) and (-270,-740), Terrasse Jean-Monnet (-348,-846), under Pont Chauderon (-720,-962).
- #4 cardboard façades: all of Voie du Chariot / Le Flon.
- #5 grey far lake: from Montbenon (-552,-698).
- #7 plain landmark: Tour Bel-Air (-383,-873).
- #12 camera in walls: (-361,-862); Voie du Chariot south wall (-381,-764); Bel-Air dock spawn (-328.5,-896.2).
- #13 smeared imagery: Flon valley sides (-240,-750).
- #14 HUD: "Off the street" at Montbenon dock (-616,-670) and (-270,-740); Tour Bel-Air label under the Landmarks card from Rue Centrale (-174,-700).

## Performance and errors
60 fps (vsync cap) in the sampled views; 74–235 draw calls across both builds, up to 2.09 M triangles (heaviest, on 4b8a62b: first person on the Grand-Pont looking SE from (-244,-769)). No console errors or warnings and `__game.errors` stayed empty. Benchmarks were running on the machine, so fps is indicative only.

## Source for the Pont Chauderon facts
Web search summary (pages not opened): [Lausanne Tourisme](https://lausanne-tourisme.ch/en/explore/pont-chauderon), [Ville de Lausanne](https://www.lausanne.ch/portrait/carte-identite/architecture-et-monuments/patrimoine-architectural/lausanne-1900/pont-chauderon.html).
