# hero-flon — the Flon's landmark buildings (Wave 8)

Layer `hero-flon` (`src/world/hero-flon/`), data `public/data/hero-flon/` (`pipeline/hero-flon/build.mjs`), test
`test/hero-flon.test.js`. The generic swissBUILDINGS3D blocks are hidden through `ctx.hiddenBuildings` (§5.6).

| footprint id | building (OSM / photos) | model |
|---|---|---|
| 780 | MAD club, Rue de Genève 23 (former entrepôt) | pink-white render with our own drawing of the murals (blue shape with white dots, pink dotted circle, purple dots, "STOP SIDA", vertical "POUR LA VIE", red "MAD"), 6-pane white windows, black café front, low hipped roof on 1 m eaves with rafter ends, solar panels (orthophoto), steel fire escape on the west wall, yellow "ENTREPÔT" band + pink tag on the east ground floor |
| 792, 797 | Les Jumeaux, Rue de Genève 21 / 19 (Port-Franc warehouses) | cream render, rusticated quoins, stone pilasters with consoles, string courses, cornice, stone window surrounds with keystones, terracotta roof, almost flat, with a skylight (no dormers: laser 2025); "Port Franc" lettering; MAD steel canopy (wall-to-wall black fascia with MAD scripts at the esplanade, cantilevered canopy on cast-iron consoles along 792), raised loading dock with railing and steps, flat glass roof between the twins, 6.4 m over the lane |
| 770 | Pathé Flon, Rue du Port-Franc 16 | teal channel-glass box (1.25 m panels, 3 transom bands, aluminium mullions) over a 1.8 m recessed glazed ground floor on round columns, green roof (orthophoto) |
| 834, 824 | Flon Pépinières (the brief's "Les Mercier": the white perforated screen in flon-2 is the Pépinières lace façade; Les Mercier are the glass blocks east of Voie du Chariot) | aluminium lace screen (tileable two-scale Voronoi web, alpha-tested, 4 m tile) with hexagonal windows, over a dark building with ribbon windows and a glazed ground floor |
| 841 | Rue du Port-Franc 11, east end of the Esplanade | white membrane cushions (bulged, vertical seams) and glass triangles in a black steel X lattice, recessed glazed ground floor |
| 802 | Rue du Port-Franc 17 | pale green enamelled-glass grid, dark glazed ground floor, vertical "QUARTIER DU FLON" strip |

Flat roofs use crops of the SWISSIMAGE high-res chunks (© swisstopo) baked by the pipeline into `roofs.webp`.

## Reference photos (Wikimedia Commons, kept in `ref/`, git-ignored)

| file | page | author | licence | date |
|---|---|---|---|---|
| M_D_Club_Lausanne.jpg (= realism `flon-1`) | https://commons.wikimedia.org/wiki/File:M%C3%80D_Club_Lausanne.jpg | Gzzz | CC BY-SA 4.0 | 2020-04-13 |
| Entrep_t_Port_Franc_Flon_01.04.2012.jpg | https://commons.wikimedia.org/wiki/File:Entrep%C3%B4t_Port_Franc_Flon_01.04.2012.jpg | Abaddon1337 | CC BY-SA 3.0 | 2012-04-01 |
| Esplanade_du_Flon-02.jpg | https://commons.wikimedia.org/wiki/File:Esplanade_du_Flon-02.jpg | MHM55 | CC BY-SA 4.0 | 2024-02-15 |
| Esplanade_du_Flon-03.jpg | https://commons.wikimedia.org/wiki/File:Esplanade_du_Flon-03.jpg | MHM55 | CC BY-SA 4.0 | 2024-02-15 |
| Esplanade_du_Flon-04-TL.jpg | https://commons.wikimedia.org/wiki/File:Esplanade_du_Flon-04-TL.jpg | MHM55 | CC BY-SA 4.0 | 2024-03-07 |
| Esplanade_du_Flon-05.jpg | https://commons.wikimedia.org/wiki/File:Esplanade_du_Flon-05.jpg | MHM55 | CC BY-SA 4.0 | 2024-03-07 |
| Esplanade_du_Flon-06.jpg | https://commons.wikimedia.org/wiki/File:Esplanade_du_Flon-06.jpg | MHM55 | CC BY-SA 4.0 | 2024-03-07 |
| Photo_Esplanade_du_Flon_Catherine_Leutenegger.jpg | https://commons.wikimedia.org/wiki/File:Photo_Esplanade_du_Flon,_Catherine_Leutenegger.jpg | Quartier du Flon | CC BY-SA 4.0 | 2017-10-01 |
| Les_Mercier.jpg | https://commons.wikimedia.org/wiki/File:Les_Mercier.jpg | Quartier du Flon | CC BY-SA 4.0 | 2009-09-11 |
| Lausanne-Flon-nuit-25.jpg | https://commons.wikimedia.org/wiki/File:Lausanne-Flon-nuit-25.jpg | MHM55 | CC BY-SA 4.0 | 2023-12-27 |

Plus `reports/realism/ref/flon-1.jpg`, `flon-2.jpg` (see `reports/realism/research.md`). The murals, lettering and
lace are our own drawings (canvas, `paint.js`); no photo pixels are used in the game.

## Evidence

- `before/` generic blocks; `v4/` current views (`views.json`, one page per view: `shoot.sh`).
- `pairs-v4.png` realism views; `matched/flon-1.png` + `pairs-matched.png`: flon-1 with a camera solved from the
  MAD corners in the photo (`views-matched.json`: x −511, z −811, yaw −10°, hFOV 72°, vertical lens shift).
- `robot-before/`, `robot-after/` (`node tools/robot.mjs --quick`).


## Tour Bel-Air / Bel-Air Métropole (visual QA flon-18)

(w19: heights and edges from the laser points of 2025: shaft and belvedere to 543.9, penthouse 546.5, tower 15.5 × 13 m; the flat roofs of the Flon carry their level as `top` in `pipeline/hero-flon/build.mjs`.)

East part of the merged swissBUILDINGS3D block 742, hidden with `ctx.hiddenBuildingParts` (ring in
`flon.json` → `belair.hide`); the "8" block (Rue des Terreaux 11/13) and everything west of the cut stay generic.
Massing read from the LOD2 roof heights of 742 and the photos: wings 513.7 m with set-back attic floors (517) behind
railings, the tower shaft to 545.7 m, five-bay belvedere, penthouse (551), Salle Métropole roof 499.4 with its fly
tower, the slanted passage through the Rue des Terreaux wing. Floors on a 3.2 m grid from Place Bel-Air (494.5):
15 storeys above Place Bel-Air, 19 above Rue de Genève (fr.wikipedia "Tour de Bel-Air"). Limestone ashlar is a drawn
tile (`ashlarTile`, 4 m, courses 0.44–0.58 m), windows have stone architraves, sill shelves, iron railings and
roller blinds; shop fronts in a travertine band follow the street level; "BEL+AIR / LAUSANNE" portico lintel.
Colliders: the six portico pillars (0.9 m in front of the footprint). Shadows: near meshes on layer 7, the far shell
as a layer-6 proxy while the near LOD shows.

Before/after: `belair-before/*.png` vs `belair-after/*.png` (views `views-belair.json`; x06 = the QA view).

| photo | author | licence | page |
|---|---|---|---|
| La Tour Bel-Air de Lausanne en 2020, vue de face.jpg | Markus Schweizer | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:La_Tour_Bel-Air_de_Lausanne_en_2020,_vue_de_face.jpg |
| Tour Bel-Air, Lausanne, 2023-1.jpg | MHM55 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Tour_Bel-Air,_Lausanne,_2023-1.jpg |
| Tour Bel-Air, Lausanne, 2023-2.jpg | MHM55 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Tour_Bel-Air,_Lausanne,_2023-2.jpg |
| Rue de Genève 2-6 - Tour de Bel-Air, Lausanne.jpg | Rudolf H. Boettcher | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Rue_de_Gen%C3%A8ve_2-6_-_Tour_de_Bel-Air,_Lausanne.jpg |
| Tour Bel-Air Lausanne grand angle.jpg | Aramini Michael | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Tour_Bel-Air_Lausanne_grand_angle.jpg |
| Tour Bel-Air et place Bel-Air.jpg | Gzzz | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Tour_Bel-Air_et_place_Bel-Air.jpg |
| Tour BelAir Grand Pont.jpg | Marzio Bergomi | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Tour_BelAir_Grand_Pont.jpg |
| Tour Bel-Air 2026.jpg | Tschubby | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Tour_Bel-Air_2026.jpg |

## Terrasse Jean-Monnet (flon-03) and Interface Flon (Place de l'Europe)

- Terrasse Jean-Monnet, roof of building 800 ("la Banane", Rue de Genève 2–6). This is visual only: the LOD2 roof
  triangles are re-laid 0.1 m higher as stone paving (the 'ashlar' material). The open edges get a 0.45 m upstand
  and a steel railing, and 13 planters with shrubs and two benches each run along the centre line. Collision and
  riding levels are unchanged (800 has no footprint collider).
- Interface Flon (Bernard Tschumi, 2001), footprint 901, hidden whole. The low station block is built on both
  footprint parts: a glazed hall, a grey expanded-metal band, a black fascia and the "métro" sign. The red-glass lift
  tower up to the Passerelle Lucy-Dutoit gets a steel frame, outlined from the LOD2 roof above 490 m. It has no
  collider: the lift is ridden through the roads ways 44385864 / 864114865, as with the generic model.
- Before/after: `europe-before/*.png` and `europe-after/*.png` (views `views-europe.json`).

| photo | author | licence | page |
|---|---|---|---|
| Place de l'Europe Lausanne 2023-1.jpg | MHM55 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Place_de_l%27Europe_Lausanne_2023-1.jpg |
| Passerelle Lucy-Dutoit-01.jpg | MHM55 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Passerelle_Lucy-Dutoit-01.jpg |
| Passerelle Lucy-Dutoit-09-ascenseur.jpg | MHM55 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Passerelle_Lucy-Dutoit-09-ascenseur.jpg |
| Édicule-lausanne-flon.jpg | Remontees | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:%C3%89dicule-lausanne-flon.jpg |
| Agence TL Flon.jpg | Lppa | CC BY 3.0 | https://commons.wikimedia.org/wiki/File:Agence_TL_Flon.jpg |
| Place de l'Europe Lausanne 2020.jpg | Christophe95 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Place_de_l%27Europe_Lausanne_2020.jpg |
| Passerelle du Grand Pont-02.jpg | MHM55 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Passerelle_du_Grand_Pont-02.jpg |

## Fnac, Rue de Genève 6 (w19, report 62)

House 800 under the Terrasse Jean-Monnet, drawn whole (`src/world/hero-flon/fnac.js`, measures in `pipeline/hero-flon/fnac.json`).

- Letters: outlines of [Fnac_Logo.svg](https://commons.wikimedia.org/wiki/File:Fnac_Logo.svg) on Wikimedia Commons (public domain there; trademark of its owner, shown
  only where the shop shows it), taken out of the square by `pipeline/hero-flon/fnac_letters.py`.
- Looked at, not kept (Wikimedia Commons): Tour de Bel-Air.jpg (front to the Rue de Genève), Tour Bel-Air Lausanne 2020.jpg (corner in the east), Tour Bel-Air et place
  Bel-Air.jpg (the column), Terrasse Jean-Monnet Lausanne.jpg.
- Laser points of 2025: place, sides and height of the column (three sides of 1.7 m, top 499.0 m), roof over the doors of the court (492.25 m).
- Not seen on any picture: the west side (behind the wall of the stairs), what hangs in the windows of the court.
