# hero-palud — Hôtel de Ville (Palud) and Palais de Rumine (Riponne)

Layer `hero-palud` (`src/world/hero-palud/`). The models are built procedurally at load time from
`public/data/hero-palud/palud.json` (28 KB: local frames, eave/ridge heights, the swissBUILDINGS3D LOD2 roof
triangles and ground samples), written by `node pipeline/hero-palud/build.mjs`.

## History (checked)
- **Hôtel de Ville**: Renaissance façade on the Palud built 1672–1675, with the
  belfry (clock tower with a lantern and spire) and the deep ground-floor arcades. Walls are grey-green molasse.
  The painted Lausanne arms (gules over argent) sit over the portal. Under the long eave there are two dragon gargoyles.
- **Palais de Rumine**: built 1898–1906 to the plans of Gaspard André (Lyon) in a neo-Florentine Renaissance style,
  funded by Gabriel de Rumine's bequest. It holds the "Université · Musées · Bibliothèque" (frieze inscription).
  The building is a symmetrical palace with a central pavilion, two square loggia towers, front wings with a ground-floor portico (loggia), two
  columns carrying winged sphinxes, and a perron down to the Riponne. Its roofs are glazed courts.

## What is modelled
| | near (< 160 m, ±15 m hysteresis) | far |
|---|---|---|
| Hôtel de Ville | 6 358 tris | 1 562 tris |
| Palais de Rumine | 38 691 tris | 5 040 tris |

- **Draw calls**: 4 materials per building (stone, roof tiles, paint, glass), so at most 8 in total.
- **Build cost**: near/far builds take 4–15 ms each and yield between buildings. Load is about 175 ms.
- **Stone shader**: an `onBeforeCompile` shader over the `facade-molasse` PBR set adds procedural ashlar, channelled and rough rustication, per-block tone, bump and soot streaks.

## Building replacement
- **Rumine**: footprint id **621** is hidden through `ctx.hiddenBuildings` plus the `buildings:hidden` event.
- **Hôtel de Ville**: it lies inside swissBUILDINGS3D block **814**, which covers the whole Palud block (6 420 m²; the Hôtel de Ville is about 9 % of it).
  - **Part-hide ring.** The layer pushes a part-hide, `ctx.hiddenBuildingParts.push({ id: 814, ring })` (§5.6).
    - The ring covers the main façade band and the arcade gallery behind it (frame u −0.4..len+0.4, c −3.4..+2.0).
    - It is tighter than the OSM way 44386403, whose outline also takes in the north-west annex and the rear wings. Those keep their generic façades, with windows.
  - **Extra rings.** `hdv.extraParts` adds 0.3 m rings around 10 generic triangles that reach into the gallery: the ceiling slab and side wall of a ground-floor passage running 31 m back through the block.
    - The pipeline checks that each ring catches no other triangle.
    - The parts of those triangles behind the gallery's back wall come back clipped in `hdv.shell`, so the passage seen from the rear stays closed.
  - **Switch to deep.** Once the buildings layer shows it handles parts (`layer.hiddenParts`, or the `buildings:parts-applied` event), the Hôtel de Ville switches to the **deep** build.
    - A 0.7 m arcade wall with the arches cut through it.
    - Behind it, one continuous vaulted gallery 2.5 m deep: groin vaults per bay with transverse ribs over the piers, a back wall with lunettes and shop doors, end walls and a floor. Shading darkens towards the back.
    - `hdv.shell` with the remaining LOD2 end walls.
    - At runtime `ctx.heroPalud.hdvMode = 'deep'`; buildings reports 173 part triangles dropped.
  - Without part support, the overlay fallback stays: the façade sits 0.3 m in front of the LOD2 wall and the roof is lifted 0.18 m.

## Colliders (`colliders.js`)
Generic footprint colliders stay. The layer adds:
- 34 portico columns and 2 sphinx columns.
- The terrace parapets in front of the wings.
- Hôtel de Ville: nothing new. The generic collider of block 814 stays at the façade line, so riders cannot enter the 3.2 m arcades and they need no colliders.
- A deck along the perron (the modelled flight sits up to 1.5 m above the DTM bank). The deck is widened over the cheek walls because OSM steps ways 342267474/5 run along its edges.

Robot `--quick` (`robot-before/` vs `robot-after/`):
- Actionable spots: 98 before; 97 after the colliders; 101 after the part-hide wiring (the +4 are fall-through spots elsewhere, after other agents' changes); 98 after the gallery.
- Ways: 99.8 %. Docks: 21/21.
- Near either building, only these remain:
  - `rumine:portico`: one non-actionable detection.
  - one non-actionable deck-gap at the perron edge.
  - the "bridges" fall-through behind the Rumine (u 66, c −47), which was already there before.

## Photo pairs
- `pairs-hdv.png`: palud-1, palud-3, hdv-street, palud-2
- `pairs-rumine.png`: rum-5, rum-1, rum-close, rumine-air

The pairs are built with `.venv/bin/python pipeline/hero-palud/pairs.py`. Shots are produced by `tools/shot.mjs` with `views.json`.

## Reference photos (`ref/`, git-ignored, not redistributed)
| file | source | author | licence | date |
|---|---|---|---|---|
| `hdv-front.jpg` | [Hôtel de ville Lausanne Palud.jpg](https://commons.wikimedia.org/wiki/File:H%C3%B4tel_de_ville_Lausanne_Palud.jpg) | Gzzz | CC BY-SA 4.0 | 2020-04-18 08:56:25 |
| `hdv-beffroi.jpg` | [Beffroi hôtel de ville Lausanne Palud.jpg](https://commons.wikimedia.org/wiki/File:Beffroi_h%C3%B4tel_de_ville_Lausanne_Palud.jpg) | Gzzz | CC BY-SA 4.0 | 2020-04-18 08:58:06 |
| `hdv-detail.jpg` | [Détail hôtel de ville Lausanne Palud.jpg](https://commons.wikimedia.org/wiki/File:D%C3%A9tail_h%C3%B4tel_de_ville_Lausanne_Palud.jpg) | Gzzz | CC BY-SA 4.0 | 2020-04-18 08:57:13 |
| `hdv-town1.jpg` | [Town hall of Lausanne 01.jpg](https://commons.wikimedia.org/wiki/File:Town_hall_of_Lausanne_01.jpg) | Krzysztof Golik | CC BY-SA 4.0 | 2020-08-26 06:56:17 |
| `hdv-town2.jpg` | [Town hall of Lausanne 02.jpg](https://commons.wikimedia.org/wiki/File:Town_hall_of_Lausanne_02.jpg) | Krzysztof Golik | CC BY-SA 4.0 | 2020-08-26 07:08:40 |
| `hdv-rathaus.jpg` | [Lausanne Rathaus.JPG](https://commons.wikimedia.org/wiki/File:Lausanne_Rathaus.JPG) | Wallisersoul | CC BY-SA 3.0 | 2011-10-26 |
| `hdv-losanna0.jpg` | [Losanna, hotel de ville, 0.JPG](https://commons.wikimedia.org/wiki/File:Losanna,_hotel_de_ville,_0.JPG) | Sailko | CC BY 3.0 | 2014-05-21 08:20:03 |
| `hdv-volte1.jpg` | [Losanna, hotel de ville, volte 01.JPG](https://commons.wikimedia.org/wiki/File:Losanna,_hotel_de_ville,_volte_01.JPG) | Sailko | CC BY 3.0 | 2014-05-21 14:25:45 |
| `hdv-palud10.jpg` | [Pl palud lausanne 10.jpg](https://commons.wikimedia.org/wiki/File:Pl_palud_lausanne_10.jpg) | Abxbay | CC0 | 2024-05-11 12:58:54 |
| `rum-1.jpg` | [Palais de Rumine 1.jpg](https://commons.wikimedia.org/wiki/File:Palais_de_Rumine_1.jpg) | Urs Zeier | CC BY-SA 3.0 | 2008-06-28 |
| `rum-2.jpg` | [Palais de Rumine 2.jpg](https://commons.wikimedia.org/wiki/File:Palais_de_Rumine_2.jpg) | Urs Zeier | CC BY-SA 3.0 | 2008-06-28 |
| `rum-3.jpg` | [Palais de Rumine.jpg](https://commons.wikimedia.org/wiki/File:Palais_de_Rumine.jpg) | Ypsilon from Finland | CC0 | 2013-07-25 13:03:08 |
| `rum-4.jpg` | [Palais de Rumine Lausanne.JPG](https://commons.wikimedia.org/wiki/File:Palais_de_Rumine_Lausanne.JPG) | Ponsfrilus | CC BY-SA 3.0 | 2006-07-15 |
| `rum-5.jpg` | [Lausanne Palais de Rumine.JPG](https://commons.wikimedia.org/wiki/File:Lausanne_Palais_de_Rumine.JPG) | Wallisersoul | CC BY-SA 3.0 | 2011-10-26 |
| `rum-roof.jpg` | [Palais de Rumine in Lausanne (roof).jpg](https://commons.wikimedia.org/wiki/File:Palais_de_Rumine_in_Lausanne_(roof).jpg) | Krzysztof Golik | CC BY-SA 4.0 | 2020-08-26 06:26:46 |
| `rum-retro.jpg` | [Palais de Rumine, retro.JPG](https://commons.wikimedia.org/wiki/File:Palais_de_Rumine,_retro.JPG) | Sailko | CC BY 3.0 | 2014-05-21 10:22:28 |
| `rum-6.jpg` | [Palais du rumine.jpeg](https://commons.wikimedia.org/wiki/File:Palais_du_rumine.jpeg) | (WT-en) Mark at English Wikivoyage | CC BY-SA 4.0 | 2005-10-15 |
| `rum-riponne.jpg` | [Riponne et Madeleine.jpg](https://commons.wikimedia.org/wiki/File:Riponne_et_Madeleine.jpg) | Gzzz | CC BY-SA 4.0 | 2020-04-13 13:58:02 |
| palud-1/2/3 | `reports/realism/ref/` (see `reports/realism/README.md`) | | | |
| `stmaire-1.jpg` | [Château Saint-Maire Lausanne 2020.jpg](https://commons.wikimedia.org/wiki/File:Ch%C3%A2teau_Saint-Maire_Lausanne_2020.jpg) | Gzzz | CC BY-SA 4.0 | |
| `stmaire-2.jpg` | [Château Saint-Maire.jpg](https://commons.wikimedia.org/wiki/File:Ch%C3%A2teau_Saint-Maire.jpg) | Zacharie Grossen | CC BY-SA 3.0 | |
| `stmaire-3.jpg` | [Chât. St-Maire, Lausanne - VD (CH).jpg](https://commons.wikimedia.org/wiki/File:Ch%C3%A2t._St-Maire%2C_Lausanne_-_VD_%28CH%29.jpg) | Nanzig | CC BY-SA 4.0 | |
| `stlaurent-1.jpg` | [Église Saint-Laurent Lausanne.jpg](https://commons.wikimedia.org/wiki/File:%C3%89glise_Saint-Laurent_Lausanne.jpg) | Gzzz | CC BY-SA 4.0 | |
| `stlaurent-2.jpg` | [Saint Lawrence church in Lausanne.jpg](https://commons.wikimedia.org/wiki/File:Saint_Lawrence_church_in_Lausanne.jpg) | Krzysztof Golik | CC BY-SA 4.0 | |
| `stlaurent-3.jpg` | [Rue et église Saint-Laurent Lausanne.jpg](https://commons.wikimedia.org/wiki/File:Rue_et_%C3%A9glise_Saint-Laurent_Lausanne.jpg) | Gzzz | CC BY-SA 4.0 | |
| `stlaurent-4.jpg` | [Eglise St Laurent in Lausanne.jpg](https://commons.wikimedia.org/wiki/File:Eglise_St_Laurent_in_Lausanne.jpg) | Ypsilon from Finland | CC0 | |

## Fixed: bright dashes along the string course
- **Cause.** The string course's top returned to the wall with a 2 cm rise. From the square the camera sits just above that plane, so the sunlit top rasterised as a sub-pixel line, and the shadow map broke it into dashes. The thin side faces of the archivolts did the same.
- **Fix.**
  - `moulding()` lays such near-flat tops flat.
  - `bandAlong()` side faces shade like the band's front.
  - The stone shader also anti-aliases sub-pixel joints and limits the bump tilt.
- **Shots.** Before and after are in `shots/before/` and `shots/after/`: `palud-3`, `hdv-arcade-eye` (eye level), `hdv-bike` (bike camera) and `hdv-string-close`.

## Old-town job (visual QA w9)

Shots: `shots/oldtown-before/` (the QA images, or my own shots before the change) and `shots/oldtown-after/`, views in
`views-oldtown.json`, shot with `pipeline/hero-palud/shoot.mjs`. That tool loads one page per view, stubs the HMR
socket so other agents' edits can't reload it mid-shot, checks the pose and retries.

- **oldtown-01 (Rumine walls invisible from the court and footway).** All four materials are double-sided now. The
  generic collider of 621 has open courts and passages, so riders can see the walls from behind; with back faces
  culled, only the window planes were left. Shots: `p043-rumine-court-chase`, `c18-rumine-missing-wall-back`.
- **oldtown-03 (floating chimney, box in the first arch).** The chimneys and dormers now stand on the actual LOD2
  roof (`roofAt`/`roofMin`): the old slope formula put them about 3 m and 2.5 m too high. The "box" was the annex's
  recessed ground floor seen through an open seam; it is closed by end returns at both ends of the façade. Shots:
  `c02-palud-hdv-front`, `c03-palud-hdv-closeup`.
- **oldtown-32 (Rumine door, arms, wing roofs).** The door is panelled oak, with raised fields, iron studs, bronze
  ring pulls, a transom and a fanlight grille. The Vaud arms are carved relief on a convex shield with a moulded
  border and the "LIBERTE ET PATRIE" inscription. The tower roofs have lead hip rolls and a toned tile colour.
  Shots: `c16-rumine-front-wide`, `c17-rumine-portico-close`.
- **oldtown-09: Château Saint-Maire** (`landmarks.js`, hides footprint **472**).
  - Square keep: molasse body with irregular windows and an arched, panelled entrance on Place du Château.
  - A corbelled machicolation table carries a projecting red-brick storey (stone-shader pattern 5: 27 × 7.5 cm
    courses, lime mortar, averaged out when the joints are sub-pixel) with a row of small arched windows.
  - Four round brick corner turrets on stone corbel cones, with tile cones and copper finials.
  - Hipped tile roof with 12 dormers and 2 chimneys; the rendered 16th-century west wing with framed windows and a
    hipped roof.
  - Heights come from LOD2: walls 561.8, apex 570, wing 552.4/556.6.
  - The generic collider stays and matches the plan, so the model has no extra colliders.
  - Shots: `c20-chateau-st-maire-south` (eye level), `c21-chateau-st-maire-west`, `c09-stmaire-chase` (chase, on
    the square; the QA pose x 137, z −1173 is inside the keep).
- **oldtown-10: Église Saint-Laurent** (`landmarks.js`, hides footprint **750**).
  - West front: wings with arched doors (panelled), windows and pilasters, an entablature, and curved gables with
    volute blocks.
  - Projecting centre: paired pilasters, a central door, a window over a balcony slab, and a clock attic with a gilt
    dial, a lead bell dome, and a lantern with a finial and weathercock.
  - Nave with tall arched windows, small lower windows where the ground allows, and a polygonal east end.
  - Hipped roof following the LOD2 eave/ridge (511.7/517.4).
  - A stair across the front: a landing plus 6 steps down to the square. It gets a deck collider
    (`stlaurent:steps`).
  - Shots: `sl-eye` (eye level; its before is the QA `p105-rue-adrien-pichard-right`), `p105-stlaurent-chase`.
  - The "west block of Place de la Riponne" in the QA note is the same monolith. The p105 frames show only the
    church, and the Riponne is 250 m away, so nothing else was changed.
- **Perron collision (people agent).** The perron already had a ramp deck, but it is reachable only from the
  square's foot: the flight stands up to 1.9 m above the DTM bank, which is more than one step-up. Walkers spawned on
  the steps ways with their baked terrain height stayed inside the stair. Six strips across the flight now get two
  intermediate ramps each (1/3 and 2/3 of the way from the bank to the treads). From anywhere on the bank, a walker
  (who queries with feet + 0.3) reaches the tread within 0.08 m in at most 3 frames; this is tested.
- **Draw calls and shadows.** Far models are stone + roof only (2 calls). Near meshes cast on `SHADOW_NEAR_LAYER`
  (7); while a model is near, a position-only proxy of its far model casts into the far cascade
  (`SHADOW_PROXY_LAYER`, 6). At most one of the four is near (they are ≥ 200 m apart).
- **Budget** (Node build).

  | Model | Near triangles | Far triangles |
  |---|---|---|
  | Saint-Maire | 11.3k | 1.2k |
  | Saint-Laurent | 5.0k | 0.7k |
  | Rumine | 39k | 4.6k |
  | Hôtel de Ville | 6.4k overlay / 7.7k deep | 1.6k |

  `palud.json` is 31 KB.
- **Robot `--quick`.** No spots at Saint-Maire, Saint-Laurent or the Hôtel de Ville. At the Rumine:
  - the pre-existing terrain ledge at (21.3, −1015.6);
  - one "fall-through" at the top corner of the perron (u 69.8, c 15.3, footway 342267472, 3 detections). A rider
    leaving the side of the deck at the landing drops 1.06 m to the DTM bank. Like the earlier deck-gap, this is the
    perron standing above the smoothed DTM. It needs a terrain fix (raise the bank to the landing) and cannot be
    fixed in the colliders.

## Known issues
- **Rumine towers**: the LOD2 data caps them at about 543 m, so from the square they read lower than the real loggia towers. The sculpted details are simplified: the sphinxes are stylised, and the pavilion has fewer reliefs and medallions.
- **Perron deck**: it is a ramp, so the bike rides the steps rather than bumping down them.
