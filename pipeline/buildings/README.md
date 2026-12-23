# Buildings pipeline

swissBUILDINGS3D 3.0 (LOD2, 2020 sheets) → per-chunk compressed meshes + collider footprints.

## Regenerate (from the repo root)

```sh
.venv/bin/python -I pipeline/buildings/fetch.py    # raw downloads → data-raw/buildings/ (cached, ~110 MB)
.venv/bin/python -I pipeline/buildings/build.py    # ~20 s → data-raw/buildings/build/ + public/data/buildings/footprints.bin.gz
node pipeline/buildings/encode.mjs                 # <1 s  → public/data/buildings/buildings.bin.gz + meta.json
node pipeline/buildings/shopfronts.mjs             # <1 s  → public/data/buildings/shopfronts.bin.gz (after the signs layer)
node --test test/buildings.test.js
```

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
     `roof-tiles`, loaded after `ready`. Roofs take the SWISSIMAGE orthophoto from the terrain's imagery service.

   Render-only rebuild while keeping the collider files byte-identical (e.g. the terrain moved meanwhile):
   back up `public/data/buildings/`, run build.py + encode.mjs, then
   `node reports/facades/keep-colliders.mjs <backup dir>` (restores footprints, roofways, collider parts of meta).
   Then `.venv/bin/python -I pipeline/buildings/collider_patch.py`: spot cuts of the shipped rings listed in
   `collider_patches.json` (robot wall-on-way fixes; idempotent; `test/buildings.test.js` checks they are applied).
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
  ground) become decks in `roofways.json`.
- Roof-only structures, and lifted structures whose rendered geometry sits wholly above the ground, get
  render-only posts (0.3 m, about 8 m grid) down to the current heightfield.
- Holes are split into simple rings; the runtime (`src/world/buildings/colliders.js`) skips walls on
  edges shared by two rings of the same building (split seams), so courtyards are not fenced off.

`npm test` (test/buildings.test.js) checks the 500 solid probes, seams, decks and known passages.

encode.mjs quantizes positions to u16 (1 cm, chunk origin), packs u into the 4th component, adds the `ext` stream,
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

## Files

| file | content |
|---|---|
| `public/data/buildings/buildings.bin.gz` | `CMB1` + JSON header (chunks: origin, scale, counts, offsets) + meshopt streams |
| `public/data/buildings/footprints.bin.gz` | `CMF1`, u32 count, per ring: u32 id, f32 yMin, f32 yMax, u32 n, n × (f32 x, f32 z) |
| `public/data/buildings/meta.json` | counts, sizes, landmarks / notable buildings (OSM name, local x/z, building ids, top y), passages, `colliders` stats, `solidProbes` (500 interior test points) |
| `public/data/buildings/shopfronts.bin.gz` | `CMS1`, u32 n, n × (f32 x0, z0, x1, z1, yb0, yb1, ytop, u8 interior kind, u8 style, u16 building + 1): shopfront panels from `public/data/signs/shopfronts.json` (render only, `src/world/buildings/shopfronts.js`) |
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
