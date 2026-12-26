# POI QA: rider "gare"

Live build https://m4n0x.github.io/lausanne-ride/ (commit 4b8a62b), 1280×720, headless Chromium on the real GPU, 2026-12-22.
60 screenshots. No console errors, page errors or failed requests. 60 fps (frame-capped) in the spots sampled, 88–248 draw calls, 1.0–1.9 M triangles.
Other benchmarks were running on the machine, so treat fps as indicative only.

Commit 8910aab ("Wave 4b", with terrain and building fixes) landed during the ride. The game was loaded once, before that commit, and never reloaded, so everything here describes that one load of 4b8a62b.
The repro links may now serve a newer build, and nothing was rechecked against 8910aab.

## Gare de Lausanne
**Verdict: in the right place and labelled, but you ride straight through it.**
The long red roof line and place card are there. The building has no collision (GARE-03), the front is generic (GARE-05), the platform roofs are one sheet (GARE-06) and there is no M2 stop (GARE-09).

## Plateforme 10
**Verdict: broken. A construction pit swallows the new museum building.**
GARE-02 (pit), GARE-04 (not recognisable), GARE-11 (MCBA roof), GARE-14 (French camera toast). The east half of the plaza rides fine.

## Parc de Mon-Repos
**Verdict: the best of the three; it reads as a park, with paths, trees, benches and fountains.**
GARE-12 (villa), GARE-13 (Tribunal fédéral), GARE-15 (dock). Sawtooth retaining walls along Avenue du Tribunal-Fédéral are known issue 2.

## Docks
- gare: fine.
- gare-sud: cramped (GARE-08).
- mirabeau: fine.
- mon-repos: on lawn (GARE-15).
- schnegg ("Georgette"): fine.

## Connecting streets
- **Avenue d'Ouchy: blocked under the railway (GARE-01). This is the most serious find.**
- Rue du Petit-Chêne: rideable where sampled; obstacles in the lower part (GARE-10).
- Avenue de la Gare and Avenue du Théâtre: no new problems where sampled.

Streets were sampled with short rides from a few points, not ridden end to end (except the Avenue d'Ouchy crossing).
Other OSM road ways tagged tunnel=true (e.g. Avenue William-Fraisse, Chemin du Treyblanc, Chemin de Montolivet) were not ridden and may be blocked like GARE-01.

## Issues

| id | severity | owner | where | what's wrong vs expected | screenshot | suggested fix |
|---|---|---|---|---|---|---|
| GARE-01 | blocker | terrain | x=-64, z=-176, h=-2.93<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-64,-176,-2.93) | Avenue d'Ouchy is a dead end where it should pass under the railway: a stone-textured terrain wall fills the road. Ridden in both directions: southbound stops at (-70,-151), northbound at (-83,-119) (from spawn=-93,-107,0.69). Should be an open underpass (OSM way 274137051, tunnel=true, layer=-1). | [s09_ouchy_blocked_from_north](shots/s09_ouchy_blocked_from_north.png), [s10_ouchy_blocked_from_south](shots/s10_ouchy_blocked_from_south.png) | Carve the DTM along road ways with tunnel=true/layer<0 and put a deck or tunnel lining over them; then check the other tunnel ways. |
| GARE-02 | blocker | terrain | x=-770, z=-485 (aerial)<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=-742,462,-447,-772,444,-484) | A pit about 12.6 m deep (ground 434.3 vs plaza 447) with jagged walls sits in the middle of Plateforme 10. The museum block in it (OSM MUDAC, -802,-493) is buried, its roof (446.9) flush with the plaza. You can ride over the edge. Should be a flat plaza with the white mudac / Photo Élysée block standing about 20 m above it (the DTM looks like it caught the construction site). | [p10_pit](shots/p10_pit.png), [p08_west_end2](shots/p08_west_end2.png) | Flatten the plaza to about 447 m in the DTM and raise or replace the museum building. |
| GARE-03 | major | buildings | x=-369, z=-350, h=3.14<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-369,-350,3.14) | The whole station building has no collision: ride from Place de la Gare straight through the façade, across an empty paved hall under a ceiling about 4.4 m up, and out over the tracks. insideSolid() is false everywhere in x -500..-260, z -355..-290. West end: spawn=-460,-345,1.75 puts you in a "street" with a brown lid over it. | [g13_through_2](shots/g13_through_2.png), [g14_through_3](shots/g14_through_3.png), [g07_west_ride2](shots/g07_west_ride2.png) | Check why pipeline/buildings treats the station footprint as lifted/passage (one covered=yes footway crosses it) and give it walls and colliders down to the ground. |
| GARE-04 | major | landmarks | x=-730, z=-475 (aerial)<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=-731,532,-365,-731,447,-475) | Plateforme 10 is not recognisable. MCBA reads as a beige/grey apartment block with a regular window grid; Photo Élysée / mudac has no visible volume; no museum is labelled. MCBA should be a long grey-brick monolith with vertical fins and few openings. | [p01_aer_south](shots/p01_aer_south.png), [p05_plaza_west](shots/p05_plaza_west.png) | Hand-model or re-material MCBA and the mudac block; add names on the façades. |
| GARE-05 | major | landmarks | x=-369, z=-314 (aerial)<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=-369,450.5,-372,-369,451,-320) | The station front is not recognisable: the central pavilion is a plain tower of about 8 identical window rows, with no tall arched windows, clock, entrance doors or forecourt canopy. | [g11_main_entrance](shots/g11_main_entrance.png), [g01_aer_north](shots/g01_aer_north.png) | Custom façade for the station: arches, clock, entrance, name lettering. |
| GARE-06 | major | buildings | x=-369, z=-285 (aerial)<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=-369,465.6,-225,-369,451.6,-300) | Platform roofs are one huge flat beige sheet that hides platforms and tracks; from the south at roof height it fills half the screen. Should be separate narrow canopies and the glazed hall, with tracks visible between them. | [g15_tracks_south_low](shots/g15_tracks_south_low.png), [g02_aer_south](shots/g02_aer_south.png) | Split the canopy footprint along the platforms, or render it as a thin darker roof on posts. |
| GARE-07 | major | buildings | x=-276, z=-191, h=1.85<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-276,-191,1.85) | Rue du Simplon / near Gare Sud: building blocks with dark undersides hang over the street with nothing under them. | [g18_dock_garesud](shots/g18_dock_garesud.png) | Extrude lifted building parts to the ground unless OSM marks a passage. |
| GARE-08 | minor | docks | x=-259, z=-204, h=1.85<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-259,-204,1.85) | Gare Sud dock is squeezed into a dark slot: rack and kiosk press against a building wall on one side, with a jagged terrain wall on the other. Should stand on open ground at Place des Saugettes. | [g21_garesud_at_dock](shots/g21_garesud_at_dock.png) | Move the dock a few metres into clear space and require clearance from footprints. |
| GARE-09 | minor | props | x=-345, z=-369, h=3.14<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-345,-369,3.14) | Place de la Gare has no M2 metro stop: no entrance, sign or shelter for Lausanne-Gare. There is only a bare zig-zag grey parapet, with the paving dipping under it. | [g03_app_north](shots/g03_app_north.png), [g25_parapet](shots/g25_parapet.png) | Add an M2 entrance with an "m2 Lausanne-Gare" sign at the parapet and level the paving. |
| GARE-10 | minor | trees | x=-364, z=-424, h=0.86<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-364,-424,0.86) | Lower Rue du Petit-Chêne: big tree trunks and lamp posts stand in the paved ride line, and a grassy/stone terrain bulge pushes into the left side of the street. Should be a clear, narrow shopping street. | [s01_petitchene_low](shots/s01_petitchene_low.png) | Keep trees off road/pedestrian polygons; flatten the terrain inside the street. |
| GARE-11 | minor | buildings | x=-645, z=-437, h=-1.19<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-645,-437,-1.19) | MCBA roof is an oversized thin slab that projects well past the walls and reads as a floating lid from the plaza. | [p03_plaza_from_east](shots/p03_plaza_from_east.png), [p09_west_block_aer](shots/p09_west_block_aer.png) | Trim the roof to the wall footprint. |
| GARE-12 | minor | landmarks | x=722, z=-575, h=3.9<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=722,-575,3.9) | Villa Mon-Repos reads as a tall apartment block (5 window rows) sitting in a dry sunken ring with a jagged base. Should be an elegant neoclassical mansion with a level forecourt and water features. | [m07_villa_ride](shots/m07_villa_ride.png), [m08_villa_fp](shots/m08_villa_fp.png) | Custom villa materials and roof; smooth the ground ring around the footprint. |
| GARE-13 | minor | landmarks | x=802, z=-615 (aerial)<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=740,575,-550,802,520,-615) | Federal Supreme Court (Tribunal fédéral) is a generic cream window-grid block with no label or place card. A local expects grey stone, a columned central front and the name. | [m05_tribunal_aer](shots/m05_tribunal_aer.png) | Add a landmark label and a portico/columns treatment. |
| GARE-14 | polish | camera | x=-690, z=-455, h=-1.19<br>[repro](https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-690,-455,-1.19) | The camera toast is French ("Caméra : première personne") while the rest of the UI is English. | [p06_plaza_fp](shots/p06_plaza_fp.png), [m08_villa_fp](shots/m08_villa_fp.png) | Use "Camera: first person". |
| GARE-15 | polish | docks | x=600, z=-600 (aerial)<br>[repro](https://m4n0x.github.io/lausanne-ride/?cam=612,524,-585,600,516.5,-600) | Mon-Repos dock stands on sloping lawn beside the path, not on a hard surface. | [m10_dock_aer](shots/m10_dock_aer.png), [m09_dock](shots/m09_dock.png) | Add a paved pad, or snap the dock to the path edge. |

## Known issues seen
- 2 (spikes, sawtooth): rail embankment edges around Avenue d'Ouchy (-105,-120); retaining walls along Avenue du Tribunal-Fédéral (700,-570); Passage des Saugettes (-259,-204).
- 4 (cardboard façades): station (-369,-340), Avenue de la Gare.
- 12 (camera clips walls): forecourt parapet (-330,-371).
- 13 (smeared imagery on slopes): Plateforme 10 cliff (-745,-500).
- 14 ("Off the street" in named places): Place de la Gare (-345,-369); west end of Plateforme 10 (-755,-478).
- 15 (square trunks, one tree shape): Plateforme 10 plaza, Mon-Repos, Petit-Chêne.

## Scripts
`shots/daemon.mjs` (one browser session, rendering paused between commands), `shots/run.sh`.
