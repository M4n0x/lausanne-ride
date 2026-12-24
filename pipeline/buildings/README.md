# Buildings pipeline

swissBUILDINGS3D 3.0 (LOD2, 2020 sheets) → per-chunk compressed meshes + collider footprints.

## Regenerate (from the repo root)

```sh
.venv/bin/python -I pipeline/buildings/fetch.py    # raw downloads → data-raw/buildings/ (cached, ~110 MB)
.venv/bin/python -I pipeline/buildings/build.py    # ~20 s → data-raw/buildings/build/ + public/data/buildings/footprints.bin.gz
node pipeline/buildings/encode.mjs                 # <1 s  → public/data/buildings/buildings.bin.gz + meta.json
.venv/bin/python -I pipeline/buildings/roofs.py    # ~25 s → public/data/buildings/roofs.bin.gz (after build.py; meshes and colliders untouched)
.venv/bin/python -I pipeline/buildings/collider_patch.py   # <1 s, after encode.mjs
node pipeline/buildings/deck_cuts.mjs              # <1 s, after collider_patch.py
node pipeline/buildings/shopfronts.mjs             # <1 s  → public/data/buildings/shopfronts.bin.gz (after the signs layer)
node --test test/buildings.test.js test/passages.test.js
```

`build.py` also writes `openings.json`; the signs layer and the grass mask read it, so run `pipeline/signs/build.py`,
`shopfronts.mjs` and `pipeline/grass/build_mask.py` after it.

Inputs: `data-raw/buildings/gdb/sb3d_1243-{13,14,31,32}/*.gdb` (FileGDB, multipatch),
`data-raw/buildings/swissimage/*_2_2056.tif` (SWISSIMAGE 2 m, 2020), `public/data/terrain/{height.bin,meta.json}`,
`data-raw/osm/osm.json` (names, landmarks, building passages, buildings missing in 2020).

## What build.py does

1. Reads the `Wall`, `Roof`, `Floor` layers with pyogrio (GDAL's multipatch layer type `Unknown|25D` is
   monkey-patched into pyogrio's type table; geometries arrive as TIN Z / MultiPolygon Z WKB, parsed by
   `wkb.py`). Deduplicates by UUID across sheets, skips `Unterirdisches Gebaeude`.
2. Clips by footprint centroid to the core area + 30 m; converts LV95/LN02 → local
   (x = E − 2538250, y = H, z = 1151750 − N).
3. Groups: building = Wall/Floor UUID; roofs join by UUID, else the footprint containing them, else
   stay standalone canopies (roofs > 6 m above ground get walls extruded from their outline).
4. Walls: foot vertices (= Floor vertices less than 2.5 m above the DTM) drop to (lowest terrain under
   the footprint − 1.5 m), so nothing floats on Lausanne's slopes. Floor faces are not rendered, except
   parts ≥ 2.6 m above the terrain (open ground floors), which also become holes in the collider.
5. Building passages: OSM highways with `tunnel=building_passage` / `covered=yes` → corridor
   (width + 1 m, ends extended 2 m). Cut out of the collider footprint; in the render mesh the walls
   inside the corridor are cut below a ceiling (ground + 3.6 m, under the lowest roof above) and a
   lining (side walls + ceiling) is added. `meta.passages[]` lists every cut (`opening3d` = rendered).
6. OSM fill: OSM buildings in the core not covered (> 20 %) by swisstopo (mostly built after 2020)
   are extruded (height / levels × 3.1 m / type default) with a flat roof.
7. Colours (sRGB u8 per vertex): walls from the plaster palette per building (hash), sandstone for the
   cathedral and Château Saint-Maire (matched via OSM names), lighter stone for other historic
   churches/castles; roofs = robust median of the aerial photo inside the eroded roof outline, used as a
   classifier (warm tile / grey / green, light / dark) and mapped onto the roof palette.
8. Facades: edge-connected coplanar triangles (merged across T-junctions) form one facade; each vertex
   stores `u` = metres along its facade (window shader coordinate). Windows only on facades
   ≥ 14 m² and ≥ 3.5 m tall; info byte = `kind << 6 | seed` (0 roof, 1 wall+windows, 2 plain, 3 stone).
   **Facade attributes** (second vertex stream `ext`, 4 × u16 = v, flags, facade height, extra; header
   `version 2, extStride 8`; shader in `src/world/buildings/facade.js`):
   - windowed facades get `N = floor(length / module)` bays (module 2.6–3.0 m per building) and `u` is stored in
     *bay units* (0 … N), so windows are centred in whole bays and never cut at a corner; shorter facades become
     plain walls. `flags & 1023` = bay width (cm).
   - `v` = metres above the facade's street level (lowest terrain along it, snapped to whole floor pitches from
     the building's lowest facade so floor lines line up around corners), stored as (v + 100) × 100.
     Pitch 2.95–3.25 m and ground-floor height 3.4–3.9 m come from the 6-bit seed (`facade_dims`).
   - `1<<10` shopfront: the street facade nearest to each OSM shop/café/restaurant node or Overture
     `shopping` / `food_and_drink` place inside the footprint (+ facades within 3 m).
   - `1<<11` shed roof: near-flat faces of large swisstopo `Flugdach` canopies (the Gare platform roofs);
     `u` / `v` = metres along / across the canopy's long axis (ribs + glazed bands).
   - `1<<12` facade: `v` is valid (plinth band, string course).
   - Wall tints: hashed per building from #efe9de, #d9d1c3, #c9c1b0, a warm ochre #dcc49c (+ #e6dccb);
     grey-green molasse for historic churches (`oldstone`, except châteaux) and named old-town landmarks
     (`MOLASSE_NAMES`: Hôtel de Ville, Rumine, Parlement, Ancien évêché, …). Cathedral / Château Saint-Maire unchanged.

   - `1<<13` tall: neo-Gothic châteaux (`oldstone` named Château…, e.g. Château d'Ouchy): lancet windows, pitch 3.8 m,
     4.4 m ground floor, ashlar courses, light stone tint.
   - Thin roof strips (edge-connected roof components with no point 0.75 m inside their outline: parapet /
     retaining-wall copings): rendered as stone wall caps in the wall colour (no tiles); low ones (< 3 m above the
     terrain) lying outside the footprint are dropped (the floating ribbon on the cathedral terrace).
   - `DROP_ROOF_WAYS`: swisstopo roofs (+ canopy posts) under the OSM `building=roof` ways over the Escaliers du
     Marché are dropped (the heroes layer models that roof). They had no collider rings.

   - `1<<14` balconies, `1<<15` stone (molasse / châteaux / Belle Époque ashlar instead of plaster).
     `ext.z` = era << 13 | facade height × 20 (5 cm; cornice / eave AO). `ext.w`: roofs = height above the
     DTM × 2 (orthophoto lean correction) + roof material << 12 (1 = copper spire, `COPPER_SPIRES`);
     balcony facades = code (bits 0–1 pattern+1, bit 2 parity, bits 3–10 bay count, 11–14 top floor, bit 15:
     first and top balcony floor only).
   - **Construction era** (Wave 6): federal building register (GWR / RegBL, BFS open-data extract
     `https://public.madd.bfs.admin.ch/vd.zip` → `data-raw/gwr/gebaeude_batiment_edificio.csv`, existing
     buildings only, GBAUJ or the GBAUP period), joined by point-in-footprint. swissBUILDINGS3D merges row
     houses into blocks, so each facade takes the era and plaster colour of its nearest GWR entry (one per
     house). Eras: 0 unknown, 1 old town (< 1850; inside `OLD_TOWN` — Cité, Palud, Escaliers, Bourg,
     Saint-François — anything before 1919 except large Belle Époque blocks), 2 Belle Époque (1850–1918;
     public / commercial blocks > 350 m² in ashlar, `BELLE_STONE`), 3 interwar, 4 post-war (1946–75),
     5 modern, 6 small structures (< 70 m², < 6.5 m: kiosks, pavilions, sheds → timber boards), 7 garages
     (GKLAS 1242). Each era has its plaster palette (`ERA_PALETTE`, sampled from reports/realism/ref), floor
     pitch / ground floor / bay module (`facade_dims`, mirrored by the shader's `bDims` and
     `facadeDims()`), and balcony rule (`BALC_ERA`: wrought-iron balconies in the old town and on Belle
     Époque 1st / top floors, cantilevered slabs from the interwar years on). The shader does the rest:
     molasse surrounds, shutters, irregular rhythm and per-house colours in the old town; pediments,
     dentils, strong cornice, arched shopfronts in the Belle Époque; bands (interwar); concrete frame,
     ribbon windows, roller shutters (post-war); panels and large glazing (modern).
   - Details (Wave 5, `facade_details`): balconies on ~35 % of residential street facades
     (`BALC_KINDS`, style `plain`, not molasse / châteaux; every bay / every other bay / central pair) and awnings
     over shopfront bays → `details.bin.gz` (`CMD1`, u32 n, 24 B per instance: f32 x, y, z, yaw, width, u8 type
     (0 balcony, 1 awning, 2 wrought-iron balcony), u8 variant, u16 pad). Rendered as three InstancedMeshes within
     260 m of the camera on the near-only shadow layer (`src/world/buildings/details.js`).
   - PBR sets (`materials.py`, ambientCG CC0, 1K webp): `public/data/materials/facade-plaster`, `facade-molasse`,
     loaded after `ready` (`roof-tiles` is for other layers). Roofs: see "Roofs" below.

   Render-only rebuild while keeping the collider files byte-identical (e.g. the terrain moved meanwhile):
   back up `public/data/buildings/`, run build.py + encode.mjs, then
   `node reports/facades/keep-colliders.mjs <backup dir>` (restores footprints, roofways, collider parts of meta).
   Then `.venv/bin/python -I pipeline/buildings/collider_patch.py`: spot cuts of the shipped rings listed in
   `collider_patches.json` (robot wall-on-way fixes; idempotent; `test/buildings.test.js` checks they are applied).
   `under` in a `cut` keeps the building solid below that height (a deck over its lower part).
   Last `node pipeline/buildings/deck_cuts.mjs`: takes the riders' space of the two Grand-Pont footbridges out of the drawn
   buildings they run through or beside (idempotent, updates `meta.json`).
9. Winding normalised (CCW = outside) so the renderer can use `shadowSide = BackSide`.
10. Merged per 250 m chunk (by footprint centroid), welded; footprints: holes split into simple rings.

## Colliders

The collider is the building's ground-level footprint, not its roof outline, so ways that are open in
reality stay rideable while buildings stay solid:

- **Open ground** (rasterised at 0.5 m from LOD2 roofs/floors): cells with no roof, a roof < 1.2 m
  above the DTM (walkable roof terraces / ground-level roofs) or a floor > 2.4 m above ground
  (arcades, undercrofts) are removed — except 0.25 m strips along real ground walls (wall bottom
  < 1.9 m and top > 0.6 m above ground), so walls drawn at ground level stay solid.
- **Overhangs**: footprint parts outside the OSM ground outline that a through-way (roads.json, no
  tunnels; must cross and continue on both sides) runs through are cut (way corridor) and the walls
  in the cut are opened in the render mesh too.
- **Lifted passages**: ways crossing a building where every wall crossing has > 2.4 m clearance and
  no slab lies 0.3–2.4 m above ground → corridor cut.
- **Tagged passages** (`tunnel=building_passage`, `covered=yes|arcade|colonnade`), see step 5.
- **Small structures** (< 20 m²) on a through-way, low canopies (≤ 6 m clearance) and covered bridges
  get no collider. Roof walkways (layer ≥ 1 footways on roofs ≤ 10 m above DTM whose ends meet the
  ground) become decks in `roofways.json`. So do terraces less than 2 m up and ways that end on a roof, where the 2025
  surface survey lies on the roof and no drawn wall stands across the way (w17, Avenue de Grancy: it was a corridor cut
  through under the terrace). A decision by hand in `passages.json` goes first.
- Roof-only structures, and lifted structures whose rendered geometry sits wholly above the ground, get
  render-only posts (0.3 m, about 8 m grid) down to the current heightfield.
- Holes are split into simple rings; the runtime (`src/world/buildings/colliders.js`) skips walls on
  edges shared by two rings of the same building (split seams), so courtyards are not fenced off.

`npm test` (test/buildings.test.js) checks the 500 solid probes, seams, decks and known passages.

encode.mjs first removes walls that lie in the same place (`undouble.mjs`: swissBUILDINGS3D builds blocks from parts, and two parts on
one line each bring their wall; 15,000 m² were there twice and flickered where one had windows and the other had none). Then it
quantizes positions to u16 (1 cm, chunk origin), packs u into the 4th component, adds the `ext` stream,
`reorderMesh` + meshopt vertex/index codecs, gzip. Runtime decodes with
`three/addons/libs/meshopt_decoder.module.js` (one mesh + one shared material per chunk).

## Wave 15 rules (blank plinths, windowless stone, shards, torn walls)

City-wide check: `.venv/bin/python pipeline/buildings/audit.py [mesh dir] [other dir] [--list N]` counts each kind of
defect in the raw mesh (~11 s). Run it on the mesh before and after any change here.

- **Windows.** Only churches, towers and the heroes stay windowless stone. Other old stone buildings get windows
  with surrounds. Long low structures without an address or a residential use are plain walls with a coping.
- **Lower storeys.** Where the ground falls along a facade the shader draws storeys below the ground floor (basement
  windows, garage and street doors, stone); one bay in seven is blank on purpose. Doors sit in bay centres and the
  window of that bay is left out.
- **`ext.z`** = era << 13 | door pattern << 11 | height * 20 (11 bits). `src/world/buildings/facade.js` decodes it.
- **Roofs.** `clean_roofs` drops shards and floating slabs; `eave_strips` cuts eaves drawn across a taller wall.
  `loose_walls` drops wall bands and gable triangles that hang in the air.
- **Grazing cuts.** `deep_cut` keeps the ground-floor wall where a corridor is less than 0.8 m deep in the facade.
  `crossed_by_way` leaves the opening where a way goes through that sliver, or runs along more than 0.12 m inside.
  The build log lists the closed ones as `GRAZE {building, ring}`. The shipped colliders are open there, so every ring
  >= 0.52 m2 needs an `add` entry in `collider_patches.json` (`{op: "add", building, ring, why}`). After changing
  these rules replace the `add` entries with the ones of the new log, then run `node tools/robot.mjs --quick`.
- **Colours.** `ERA_PALETTE` is mostly off-white, grey and pale beige, with single pink, ochre and salmon houses. One
  colour per real house (nearest GWR entry). In the old town `facade.js` splits long walls into houses; the first keeps
  the pipeline's colour. `HOUSE_LOOKS` gives single houses their own colour, ground floor band and balconies.
- **Shops.** A shop goes to the nearest outside wall (planes inside a block do not count). A facade is a shop only if it faces a way (within 9 m, or within 20 m without a bank above 0.8 m).
  `shopfronts.mjs` applies the same test to the panels and prints the ones it drops.
- **`ROOF_STRIPS`**: walkways on a roof that `roof_walkways()` cannot find by itself (the paved edge along the front of the
  Mon-Repos car park: its west end meets no ground). They go into `roofways.json` with the others and are decks like those.

## Wave 17 rules (churches, shopfronts on their own wall)

- **Churches** (`churches.py`): `LOOKS` gives each OSM way its window kind (pointed, round, slot), stone or plaster and a colour,
  from its date and architect, not from photos. Windows are drawn by `facade.js` ("church windows"): no extra geometry. A
  chapel merged into a block is found through the OSM way inside the footprint.
- **Dug-in structures** (`dug_in`): a flat top level with the ground on a fifth of the rim, no housing, office or shop: plain wall.
- **Shop facades** need a way within reach that lies within 1.2 m of the wall's foot. Awnings hang in the storey on the street,
  at most 5 m over it. A low annex in line with a taller wall has its own top (`shop_annex_tops`).
- **`wall_probe.mjs`** (used by `shopfronts.mjs`): rays against the drawn walls. A panel moves onto the wall behind the glass, ends
  where that wall steps, and stays under an overhang and under the storey's ceiling. `shopfronts.mjs` also rewrites
  `details.bin.gz`: no street door behind a panel, no door or awning sunk behind another plane. It must run after every
  `encode.mjs` / `build.py`, and can run twice.

## Paths through drawn walls (`passages.py`, wave 15)

After the tagged passages, `passages.py` walks every rideable way 1.2 m above its surface. Where it meets a drawn wall the place
becomes `open` (opening with side walls and ceiling), `notch` (cut free up to the sky), `door` (the wall stays and is solid),
`recess` (niche with a dark back wall), `clear` (no wall in reality) or `skip`. The rules are in `decide()`; `passages.json`
overrides them per way and building, with the reason. A tunnel mouth of the walls layer behind a facade (`portal`) is opened too; while
the ground climbs in front of its headwall the view ends at a dark back wall, without the climb it is open to the headwall.
The drawn hole and the hole in the collider are the same polygon. Where two openings overlap, the first one keeps the ceiling and
the side wall; a strip closes the step between ceilings of different height. A slab less than 1.2 m over a way (less than head
height where the survey shows open ground) has no wall at eye height, so it is looked for separately (`under_slabs()`) and cut free.

`node tools/ghost-walls.mjs [--all] [--json file]` (< 1 s) lists what is left in the shipped data: `ghost` = drawn wall the bike
rides through, `invisible` = collider without a drawn wall, `shut` = drawn and solid. `test/passages.test.js` fails on a new one.
Then open the wall or close the path in `passages.json`.

## Roofs and walls that LOD2 leaves out (wave 17)

`prepare()` completes the source before anything is drawn; the log line `roofs {...}` counts each rule.

- **`join_orphan_roofs`**: a roof with a UUID of its own over a building with walls and no roof goes to that building.
- **`solid_roofs`**: where no `Roof` covers a footprint, the upper faces of `Building_solid` do (194 buildings).
- **`close_outline`**, **`site_walls`**: outline runs without any wall get one from the roof down (Rue du Lion-d'Or); buildings
  recorded under construction (`Im Bau`) also under open roof edges.
- **`roof_wings`**: roofs far past their walls. A building in OSM or a large high roof the survey confirms becomes a walled
  building of its own; over open ground without one the roof goes; the rest are canopies on posts. New buildings are appended
  to `all_b`: ids are list positions, and heroes, patches and `HOUSE_LOOKS` refer to them.
- **`hanging_decks`**: a low roof over an opened passage goes, with the passage's ceiling (Rue du Petit-Chêne).

`b['roofs']` are the source roofs, `b['shown']` roofs that are only drawn, `b['source']` the roofs before a wing was cut off, and
`b['wing']` the building a wing comes from. Colliders are judged by the source roofs, so that a better drawing does not open or
close a path; use `drawn_roofs(b)` for what is visible.

A new wing can reach a bike dock or a tree: run `pipeline/trees` and `pipeline/docks/build.mjs --spawns-only` afterwards.

## Roofs (`roofs.py`, wave 15)

`roofs.bin.gz` holds one look per building and the parts that stand on its roof; `src/world/buildings/roofs.js` applies
both while the chunks are decoded, so the parts use the buildings' draw calls, shader, shadows and hiding. In a group
`bld` a building then has a second run of triangles: its roof parts.

- **Planes**: coplanar roof triangles of a building. Pitched means steeper than 14 degrees; flat parts get their own look.
- **Material and colour** come from the planes that face the photo's sun, from the brighter half of their pixels (cast shadows
  and moss are the dark tail). Warmth `(R - B) / luminance` separates grey roofs (< 0.08 to 0.12: slate, fibre cement, zinc)
  from tile, and ranks tile from brown to orange. The key colours in `pitched_look()` were set against ground photos.
- **Parts**: swissSURFACE3D raster 2025 minus the LOD2 roof, minus the plane's median (survey offset). Not used: planes off by
  1.5 m or more (rebuilt), cells within 1 m of a higher roof, green or over 6 m high groups (trees), low or long groups at
  the rim (parapets, gutters). Groups on a slope that are highest at their downhill end are dormers; small, narrow ones
  chimneys; large ones on flat roofs lift houses and plant ("boxes"). LOD2's own dormers are planes and leave nothing over.
  A dormer is lowered until its roof ends in the slope behind it, and dropped below 0.9 m: else its box stood out past the ridge.
  A wide "chimney" on a slope, lower than the ridge, is a dormer too.
- **Skylights**: 0.4 to 3 m² without the tile's warmth in the photo of a tiled slope. Only clear rectangles: many are missed.
- `ROOFS_DEBUG=<file.npz>` stores the rasters and parts for an overlay on the photo.

In the shader the orthophoto no longer gives the roofs' colour, only their pattern (pixel over the mean of 5 m around it).
Near the camera `createRoofEdges()` adds gutters with a fascia, ridge tiles, chimney caps and pots. Further
away a chimney's cap is a painted band. Parts have a `size` that decides how far they are drawn; it stays under `SHADOW_AREA`,
so chimneys and dormers cast shadows while riding but not in the coarse aerial shadow map.

## Files

| file | content |
|---|---|
| `public/data/buildings/buildings.bin.gz` | `CMB1` + JSON header (chunks: origin, scale, counts, offsets) + meshopt streams |
| `public/data/buildings/roofs.bin.gz` | `CMR1`, u32 buildings, u32 parts, then columns: roof material and colours per building; position, size, heading, slope per part (`write()` in `roofs.py`) |
| `public/data/buildings/footprints.bin.gz` | `CMF1`, u32 count, per ring: u32 id, f32 yMin, f32 yMax, u32 n, n × (f32 x, f32 z) |
| `public/data/buildings/meta.json` | counts, sizes, landmarks / notable buildings (OSM name, local x/z, building ids, top y), passages, `colliders` stats, `solidProbes` (500 interior test points) |
| `public/data/buildings/shopfronts.bin.gz` | `CMS1`, u32 n, n × (f32 x0, z0, x1, z1, yb0, yb1, ytop, u8 interior kind, u8 style, u16 building + 1): shopfront panels from `public/data/signs/shopfronts.json` (render only, `src/world/buildings/shopfronts.js`) |
| `public/data/buildings/openings.json` | `{version, openings:[{b, way, do, y:[floor, ceiling], p:[x,z,…]}]}` outlines of the openings of `passages.py`; for the pipeline and the tests, not loaded by the game |
| `public/data/buildings/roofways.json` | `{version, decks:[{building, way, width, pts:[[x,y,z]…]}]}` walkways over walkable roofs (added as `kind:'roof'` decks) |

Note: the Vite dev server serves `*.gz` with `Content-Encoding: gzip`; `src/world/buildings/load.js`
therefore fetches in the browser itself and gunzips only if the gzip magic is still present.

## Building replacement (Wave 8, ARCHITECTURE §5.6)

Every chunk of the header carries `bld: [[footprint id, triStart, triCount], ...]`: build.py writes each
building's triangles as one run, encode.mjs regroups them after meshopt's cache reorder (stable inside a
building). Details store `building + 1` in their last u16. The runtime drops the runs / details / shopfronts of
`ctx.hiddenBuildings` (at build time and on `buildings:hidden`); colliders are untouched.
One footprint id = one swissBUILDINGS3D object (a merged block is hidden as a whole).
Parts of a merged block: `ctx.hiddenBuildingParts = [{ id, ring }]` drops that building's triangles whose centroid
lies in the ring (and details / shopfronts whose anchor, 0.5 m inside the wall, does); the layer exposes
`hiddenParts: true` and emits `buildings:parts-applied` `{ ids, triangles }` after each apply with parts
(`src/world/buildings/hide.js`).

`node pipeline/buildings/well_posts.mjs` (w15): moves canopy posts that stand in an open underpass stair to beside its
parapet, in the shipped `buildings.bin.gz` (run after `pipeline/metro/build.py`; idempotent). `build.py` has the same rule.
