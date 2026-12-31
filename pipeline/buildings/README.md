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
node pipeline/buildings/holds.mjs                  # ~10 s → `holds` in roofways.json (after the hand-made models)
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
     balcony facades = code (bits 0–1 pattern+1, bit 2 parity, bits 3–10 bay count (central bays) or bay of a house door + 1, 11–14 top floor, bit 15:
     first and top balcony floor only).
   - **Public fronts** (w19, `civic.py`): the register's class of use decides over the dress of flats: schools, hotels, hospitals, museums
     (≥ 300 m²) and offices, shops (≥ 450 m²) of before 1946 have pale stone or plaster without shutters and balconies; offices, shops and
     schools of after 1946 have no balconies. Per house or, in a merged block, per facade (nearest entry). Test: `test/buildings-public.test.js`.
   - **Schools** (w19, report 102, `civic.schools()`): every house the map calls a school, kindergarten or college (or that is one by its `amenity`), whatever the register says;
     not halls, universities or the old houses of the Cité. Storeys of 4.0 m (after 1945: 3.5 m, window bands), windows 1.75 x 2.45 m in threes, no shutters, no balconies, no doors of
     flats but one entrance of two leaves on the front nearest its street. `ext.w` of a facade without the balcony flag: 0, or 1 | (bay of the entrance + 1) << 1. `meta.json` `schools`:
     `[house, name or null, x, z, heading, height for the name, width]`; `signs/build.py` puts the name there. Fences of the playground of Villamont: `props/edges.json`.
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
   `collider_patches.json` (robot wall-on-way fixes; idempotent; `test/buildings.test.js` checks they are applied). A `cut` with a `ring` takes
   that area out of the footprint instead of a strip along a way (w19: terrace and shop of Notre-Dame, forecourt of the Palais de Rumine).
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
- **Walls outside the rings** (`holds.mjs`, w28): 76 houses had walls that stand out of their outline on the map, 15 had no ring at all
  (the pavilion on the underground car park of Montbenon), and nobody was stopped by the posts of a canopy: a rider went through 2.4 km
  of drawn wall. After the houses and the hand-made models `node pipeline/buildings/holds.mjs` (10 s) looks for every wall and post that is
  drawn at the height of a rider (0.9 m over the ground before it) and stops nobody, and writes a wall of its own for it: `holds` in
  `roofways.json`. The middle of a way (1.4 m to either side) stays free: what is drawn there stands across the way, a fault of the
  drawing, and the step prints a list of those. `node tools/ride-through.mjs` shows what is open, `test/holds.test.js` keeps it.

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
- **House doors** (`entrances.py`, w19): one per entrance of the federal register (`entrances.json`, from `eingang_entree_entrata.csv`), in the bay
  nearest to its point, which lies 1 to 3 m behind the door; between walls about equally near the one towards its street or paved ground. None on a
  neighbour's wall, in a shop window, gate or café front (last run), schools and churches keep theirs, garages the shader's. A house without an
  entrance gets one plain door towards the nearest way. The bay goes into `ext.w` (bits 1-7 and 8-15: bay + 1; with balconies in bits 3-10); on
  fronts with more doors, or balconies on the central bays, it is cut out of the mesh and has door code 1. `entered.json` (data-raw) says which
  entrance got which door, or why none.
- **Number plates and addresses** (`numbers.mjs`, at the end of `shopfronts.mjs`): `numbers.bin.gz` counts the doors of `details.bin.gz`, so the two
  files belong together; `addresses.json.gz` is for "Go to" of `?report`. Numbers like "9.1" (annexes, back doors) get no plate.
- **`ext.z`** = era << 13 | door code << 11 | height * 20 (11 bits). `src/world/buildings/facade.js` decodes it.
- **Roofs.** `clean_roofs` drops shards and floating slabs; `eave_strips` cuts eaves drawn across a taller wall.
  `loose_walls` drops wall bands and gable triangles that hang in the air.
- **Grazing cuts.** `deep_cut` keeps the ground-floor wall where a corridor is less than 0.8 m deep in the facade.
  `crossed_by_way` leaves the opening where a way goes through that sliver, or runs along more than 0.12 m inside.
  The build log lists the closed ones as `GRAZE {building, ring}`. The shipped colliders are open there, so every ring
  >= 0.52 m2 needs an `add` entry in `collider_patches.json` (`{op: "add", building, ring, why}`). After changing
  these rules replace the `add` entries with the ones of the new log, then run `node tools/robot.mjs --quick`.
- **Colours.** `ERA_PALETTE`: for Belle Époque to today the walls that street photos show, one entry per house (`looks.json` `mixture`, see "Fronts after street photos");
  for the old town a list by eye, mostly off-white, grey and pale beige, with single pink, ochre and salmon houses. One
  colour per real house (nearest GWR entry). In the old town `facade.js` splits long walls into houses; the first keeps
  the pipeline's colour. `HOUSE_LOOKS` gives single houses their own colour, ground floor band and balconies: one front (`line`) or all walls (`at`, a place in the house).
- **Shops.** A shop goes to the nearest outside wall (planes inside a block do not count). A facade is a shop only if it faces a way (within 9 m, or within 20 m without a bank above 0.8 m).
  `shopfronts.mjs` applies the same test to the panels and prints the ones it drops.
- **`ROOF_STRIPS`**: walkways on a roof that `roof_walkways()` cannot find by itself (the paved edge along the front of the
  Mon-Repos car park: its west end meets no ground). They go into `roofways.json` with the others and are decks like those.

## Fronts beside a way (wave 19, `overhangs.py`)

A way inside swisstopo's outline used to open the ground floor (`osm_gap_cuts`), whatever it was: a pavement mapped on the front, the
outline of a square, a bridge along the house. 236 houses stood 1 to 4 m back under their upper floors for it (454 strips, 11,692 m2).
Now a way opens a house without a tag (`tunnel=building_passage`, `covered`) only if it goes through it, or if the 2025 laser saw open
ground under the edge there (`overhangs.json`, `open`: 19 strips at 18 houses). Bridges never do. The lines beside the `closed` fronts
are moved off the wall (`pipeline/roads/fronts.py`), so nothing has to be cut for the bike.

```sh
.venv/bin/python pipeline/roads/build_roads.py --as-mapped        # the lines where OSM has them (roads.json is rewritten: build it again after)
BLD_OVERHANGS=1 BLD_JOBS=1 .venv/bin/python pipeline/buildings/build.py > log      # lists the strips, writes nothing
.venv/bin/python pipeline/buildings/overhangs.py log <folder with pts.npy, cls.npy, off.npy> --list
```

`sky` in `overhangs.json`: the part of such a strip with nothing over it (`overhangs.py --sky <points>` marks it anew). The outline of 2020 is too big there: `under_the_sky()` takes it out
of the outline, the roof and the walls and gives the house a wall along it. Before, a drive beside a house was a covered passage with loose pieces of wall (Rue du Simplon; nine strips, eight houses).
`down` in `laser_hand.json` does the same for the end of a long block that was pulled down since 2020 while the rest stands (ring, house, a point in it to check the number).

`WALLS_BY_HAND` in `build.py` holds the two houses that no rule gets right: 974 under the Passerelle du Grand-Pont (its front stands back as
the laser has it) and 973, where the stair to the metro starts in the low wing (`pipeline/metro/wells.py`, `y` and `cut`).
`closed_shells`: swisstopo files some 30 blocks of flats, offices and schools as "Offenes Gebaeude"; drawn whole, they did not
hold the bike. What is storeys high and a building in OSM is a house. `HOUSE_LOOKS`: fronts with the look of a photo, and no awnings.

## Ground floors as they are (wave 19, `ground_floors.py`)

Three measured files, used by `build.py` (walls) and `shopfronts.mjs` (gates, doors):

- **Shop windows only at a shop.** `Shops`: the bays behind a panel of the signs layer, or within 3.6 m of a shop of the map without a panel.
  A merged block used to get them from corner to corner. Count: `node tools/ground-fronts.mjs > f.json; .venv/bin/python pipeline/buildings/fronts_audit.py f.json`.
- **`garden_fronts.json`** (`garden_fronts.py`): walls with a garden, a square or a deck level with their top (laser): garages and cellars. Plain
  concrete, masonry in the old town: no windows, doors, shutters or awnings. Not where people work, or live behind more than one storey, unless the map
  has a car park there; not with a shop.
- **`gates.json`** (`gates.py`): `gate` = a drive of the map, an entrance of a car park, or a drive between walls that the laser sees, ends at the front;
  `open` = the laser sees ground more than 1.5 m behind the front under the house, between closed walls: `build.py` opens the ground floor there
  (`gap`), the gate stands at the back. `shopfronts.mjs` puts the gates on the drawn wall (a shop's window goes first), after the mouths
  in `shopfronts.bin.gz`; `src/world/buildings/portals.js` draws them.
- **`ground_hand.json`**: fronts with a plain ground floor, doors, and shops without a shop window, by hand, each with its reason.
  `no_gate` (w24): points of `gates.json` where `shopfronts.mjs` sets no gate, because a model draws the doors there.

Both measuring scripts need the classified laser points (`LASER=<folder>`, as `overhangs.py`) and run only when the houses change; about 30 s each.
Tests: `test/ground-floors.test.js`, `test/gates.test.js`.

## Fronts after street photos (w25, `looks.py`, `looks.json`)

Open street photos (Panoramax, CC BY-SA 4.0, autumn 2024; three fronts on the Avenue Général-Guisan: September 2023) say what no register knows: the colour of a wall, its shutters, how many windows lie side by side. `looks.json` has one
record per front that a photo shows well. The photos themselves are not part of the project.

- **Record**: `line` (left to right as seen from the street), `wall`, `ground` (ground floor, where it differs), `era` (the look of the shader that comes closest), `bays`, `storeys`,
  `shutters`, `balcony` [pattern, floors], `stone` (joints: only where the wall is stone, not for a plastered house with stone corners), `blind` (no windows), `awnings` [[from, to, colour], ...] (metres from the left end; what the photo shows unrolled, one canvas each, and nothing else: elsewhere two of three shop windows get one by rule), `low` (the colour of the ground floor reaches so many storeys higher), `cut` (one house of a row that
  is a single wall in the survey: the wall is cut there), `family`, `photo` (date), `address`.
- **`build.py`** reads them in `house_looks()` after `HOUSE_LOOKS` and `podiums.json`, which win. A wall takes the record that shows most of it (two fifths of its area at least); an awning ends where its wall ends. The other walls of such a house take its colours, storeys and shutters (`same_house`). Flag 2048 together
  with 4096 in `ext.y` tells the shader: the six bits of the seed are then storey height (3) and shutters (3), and the wall is one house from end to end. No new stream, no new texture.
- **How the photos were matched**: a street photo has a rough place and direction. Each was fitted to the houses, kerbs and road paint of the model (lens 1.17 x the width of the
  picture, camera 2.24 m over the road). Correction: median 1.9 m and 1.0 degree. Two photos in a row agree within 0.6 to 1.4 m. What did not fit was left out.
- **What is measured**: the tint of the wall between the windows, over up to all photos of a front, against the asphalt (one front in different photos: median deviation 1.8 in Lab a, b).
  **What is read by eye**: the family (cream, beige, pink ...), shutters, bays, balconies. The lightness is the middle of the family, moved by the measurement inside narrow limits:
  shade and the camera's tone curve do not allow more.
- **Second round (w28, `source` KartaView)**: 274 records on 177 houses of the south, the west and the lake side after the free street photos of KartaView (CC BY-SA 4.0, 2016 to 2021), seven drives. Their GPS is
  5 to 15 m off, so each drive was first put together from its own pictures (structure from motion) and then fitted to the model as a whole; single photos were then fitted once more to the edges of the houses.
  Coloured walls: the pixels of the wall that have the colour, against the asphalt, less what the camera of the drive adds (one front in several photos: within 3 in Lab a, b). Plain walls: near the middle of their family.
  A record of the first round goes first. `line` may be a piece of a wall (`cut`): a fire wall with one column of windows is blind, one bay, blind.
- **Not there**: the old town and quiet side streets have no photo, or none that could be matched. Houses with a model have no record.
- **`mixture`**: the colours per age, one per house. The photos follow the main streets of the east and north, so quiet quarters are represented by them.

Test: `test/looks.test.js`. After a change: `build.py`, `encode.mjs` and the steps after them, then the signs.

## Fronts under a terrace (wave 19, `podiums.py`)

The laser calls a garden on a one-storey shop front "ground". The game made a terrace with a plain wall (`top-p…`) out of such places and put the shops of
the storey below up on the garden (Avenue de la Gare 20 to 26). `podiums.json` lists the walls that are house fronts in reality:

- `fronts`: `line` on the pavement (outside on the left of its direction as seen on the map from above with north up: a south front runs east to west), `roof` (laser), look, and bays: `bays`
  one by one, or `bay` with `shops`, `doors` and `fill` for a row laid out by itself. Each has `why`, `source`, `guessed`.
  `wall` instead of `line`: the line of the terrace's wall in `walls.json`, the front stands 30 cm before it. `rows`: windows of a storey above the shops, at one level.
  `boards`: panels before the wall. Both for the shopping centre Rue de la Borde 3, two storeys high.
- `houses`: lines that cut the wall of a merged block into its houses, each with its own look (`HOUSE_LOOKS` of `build.py`, and `panel`: painted fields between windows).

A front is a strip of house 28 cm thick before the terrace's wall. That wall and the cut in the ground stay, so ground, roads and props need no new build. The strips come last:
their numbers follow those of all other houses. `meta.json` `podiums` hands the bays on to `pipeline/signs/build.py` (a shop named there hangs in its bay and nowhere else)
and to `shopfronts.mjs` (glass for the bays without a shop, doors). Houses, signs, houses, signs: the shop bays upstairs go in the second round.

```sh
.venv/bin/python -W ignore pipeline/buildings/podiums.py        # the fronts and their bays
```

How the wrong ones were told from the right ones (68 shops with a wall down to a street before them): between door and wall there is no way of the map, and the
register of buildings or the map has the entrance out on the terrace, next to the wall. Where a lane or a pavement passes the door the shop stands right (Rue du Maupas,
Rue Louis-Auguste-Curtat, Rue du Grand-Pont). Rue du Rôtillon is such a lane too.

Test: `test/podiums.test.js`.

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

**Openings (wave 19).** An opening is as wide as its way: stairs +0.1 m, foot and cycle ways +0.4 m, driveways +0.6 m, arcades
+1.0 m (`passage_corridor()`), 2.9 m high for foot ways, 3.4 m for others. `openings.json` lists them all, with the mouths in the
facades (`m`: x0, z0, x1, z1, top) and `a`, the half width of a round arch. Every later step reads it: shop fronts, signs, lanterns
and street plates keep off the mouths, `shopfronts.bin.gz` carries them to the game, which draws no window behind one and a frame
round it (`src/world/buildings/portals.js`). In `passages.json`, `pts`, `w`, `h`, `arch` and `solid` (rings that stay house, such
as a corner pier) describe an opening by hand; with `pts` it replaces the mapped one.

**An arcade with a layer of its own (wave 19).** `top` gives the ceiling of an opening along `pts` as heights, `light` = `{ring, to}` a court
under glass in it: no ceiling there, and roofs lower than `to` are cut open. The Galerie Saint-François (`src/world/galerie`) uses both.

**Roofs on posts.** `open_roofs()`: where OSM has `building=roof` and no house, a building it fills loses its walls and stands on
posts; under a roof that is a part of a house the house is open up to that roof. Stations are drawn by the metro layer.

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

## Houses as the laser of 2025 finds them (`laser.py`, wave 19)

LOD2 is from 2020, the laser survey from spring 2025. `laser.py` compares every building with the points and writes
`laser_2025.json`; `build.py` applies it at the end of `prepare()` (`apply_laser`). Hero buildings are left alone.

- `buildings[].do`: `gone` (the survey finds the ground; footprint, walls and roofs are emptied), `lift` (same shape, moved by `dy`),
  `model` (new outline from the map or the points, and roof planes), `keep` (on the map since after the flight), `look` (no
  clear shape: unchanged). Each has a reason (`why`).
- `new[]`: building points of at least 25 m2 outside every footprint and canopy, or outlines of the map with building points.
  Not taken: points level with the ground, scaffolds, eaves and canopies along the front of a house, roofs a way runs through.
- `laser_hand.json` holds the few decisions made by hand, with their reason. A record of `new` with `gone` was none (the terrace corner behind the Palais de Rumine, w19): it keeps its number, with nothing behind it.
  Built since the flight (w24; outline and floors from the map and the register, heights, roofs and fronts GUESSED, each named in `why`): the classrooms of the Collège de l'Elysée (one
  floor in 2026; the tender adds one in 2027 and one in 2028: raise the roof plane then) and the Collège Champittet in `new`. The pavilion of the Collège de Béthusy (2901, on the map already)
  and Chemin des Allières 5bis (477, on the outline of a house pulled down) keep their numbers: `decide`, the roof in `laser_2025.json` by hand. All four are in `roofs_off_laser.json`,
  so that `laser_roofs.bin.gz` (written by `tools/roofs-off-laser.py --samples`) does not hold a survey of before against them. A house the survey sees only through the roof over it (the club under the road
  bridge 2885, the room on platform 1 of the station 2837) has its height from `laser_hand.json`, guessed.
- **No number moves.** A gone building keeps its slot; the wings keep the order of `wings.json`, whatever the ground makes of them (a missing one leaves its slot empty, a new one goes behind `new[]`); new ones are appended after the wings, in the order of `new[]`.
  `build.py` stops if a listed building is no longer at its place. When `laser.py` is run again, the entries of
  `collider_patches.json` with an id from the first new building on must be checked.

Run it again only when the buildings before it change (`LASER` = folder with `pts.npy`, `cls.npy`, `off.npy`; `META` = the
Overpass answer with the edit dates of the map's buildings):
`LASER=... META=... .venv/bin/python pipeline/buildings/laser.py` (~40 s), then `pipeline/rebuild.sh city`.

Other rules of the wave: garages, sheds and kiosks (`building_era`: small and low over the ground at their rim) have no
house doors, shutters or balconies; awnings and balconies need a drawn wall behind their whole width (`shopfronts.mjs`);
walls given to a canopy follow its roof (`roof_walls`); `slits.py` finds holes in the outline that show the hollow
inside and `slit_walls` closes them, except where a way goes through; `inner_strips` cuts eaves that run across a taller wall.

## Houses of a block, and low buildings (`laser_parts.py`, wave 19)

`laser.py` judges a block as a whole; swissBUILDINGS3D joins a row of houses to one block, so one house of ten that got two storeys more passed as right.
`tools/drawn-roofs.mjs` writes the roofs as drawn, `tools/roofs-off-laser.py` compares them with the points and lists the places, `laser_parts.py` measures
them and writes `laser_parts.json`; `build.py` reads that after `laser_2025.json`:

- `parts[]` (`apply_parts`, `redraw_part`): within `ring` the block gets the roof planes `parts`, walls down to the roof beside it or to the ground, and loses
  what it had there; what no plane covers is open ground and leaves the outline. The number of the block stays.
  From 2.0 m on (2.5 m before w27: a set-back top storey is 2.2 to 2.5 m). `"yard": true`: the ring is a court that is a hole in the outline, over which the model has a roof.
- `new[]` (`new_houses`): low buildings and canopies from 12 m2 on, behind all other houses, so that no number moves. `open` = a roof on posts, `hung` = a canopy on
  the front of a house, without posts; `edge` = how deep its edge is (0.2 m by rule), `rgb` = its colour after a photo. The order is the numbers: only append; a row to be
  taken away gets `"gone": "why"` and keeps its number, with nothing behind it.
- Entered by hand after the laser (w27), because the tool cannot fit them: the stepped top storeys of 799, the open court of 458, the glass roof of 578, the planted roof of 2531,
  the pavilion in the Flon, the red vault over a hotel's entrance at (-490, 222); the canopy at the Riponne in its full 42 m.
- `laser_parts_hand.json`: `yes` and `no` by hand with the reason; `roofs_off_laser.json`: places that another layer draws or that stood for a season, for the tool.
  Never let the tool take away a house that was built after the flight of April 2025: three stand under `no` with the reason.
- **Halls held for gardens** (`HALLS` in `seen_roofs.py`): a planted roof with a path at its level on one side was laid under the ground; a hall named there stays a roof. `seen_roofs.bin.gz`
  got the hall's cells only: a new run of the script would also drop 232 cells of the garden at Montbenon.
- **Roofs under a hidden owner** (`roofs_of_their_own`): a block's roof belongs to one house; where a model by hand hides that one, the house beside it gets its share.

```sh
node tools/drawn-roofs.mjs roofs.f32 && node tools/drawn-ground.mjs ground.f32
.venv/bin/python -W ignore tools/roofs-off-laser.py $LASER roofs.f32 ground.f32 --all --json places.json
LASER=... .venv/bin/python -W ignore pipeline/buildings/laser_parts.py places.json      # appends what it finds; PREP=<file> keeps build.py's prepare
```

`tools/models-off-laser.py` does the same for the models by hand, model by model (roofs at another level, outline too far out or too short); its places are held by
`test/models-laser.test.js`. A roof of the points that rises in steps of exactly 2.0 m, or floats over a house by 4 to 5 m, is a scaffold (old post office, clock-tower building at Ouchy): look at the photo first.


## Odd parts of LOD2 houses (wave 19)

- **Mansard slopes** (`steep_slopes`): a leaning roof plane at least 1.2 m high is a roof however steep it is; it was painted as a wall
  or taken for a coping (15,500 m2 on 204 houses stood as white aprons over the top floor).
- **Leaning walls** (`solid_roofs`): a face of a solid that starts at its foot is a wall, not a roof (white plank in the Avenue de Béthusy).
- **Missing triangles** (`slits.wedges`, called by `close_slits`): two leaning open edges that meet in one point have a triangle of wall
  between them, which LOD2 leaves out on 9 houses. It is put in unless a way crosses it; `join_wedges` makes it part of the wall beside it.
- **Fronts with a hole** (`see_through.py`, `see_through.json`, w20): LOD2 leaves out parts of walls, often one of the two triangles of a front, now and then
  the whole of it; walls are drawn from the outside only, so one looked from the street into the hollow block (334 houses). `node tools/hollow-fronts.mjs`
  looks from every street and path at the drawn houses and lists the ones where the back of a wall comes first; `--add` puts those lines of sight into
  `see_through.json`. The build follows each: the rest of a front in the plane of the part that is there, else the face the closed solid has, else a wall over
  the outline, else the slit itself from side to side. A piece is refused where one sees a real front or the sky behind it (`hollow`). `anew` in the same
  file: five fronts whose corners are joined askew in the source, built anew over a line. After a change to walls or roofs run the tool again: a look that
  no longer ends in a hole does nothing, a new hole needs its look. Left open on purpose: porches, open corners, passages. Test: `test/hollow-fronts.test.js`.
  A hand-made model counts as a wall there: what one sees of it is no hole in the house behind (w20; it had counted 96 looks at a glazed shop).
- **Space that a model leaves open** (`SPACES` in `deck_cuts.mjs`, w20): boxes in the frame of a hand-made model, each a list of half spaces; the triangles of the surveyed house are cut along them. The start of the Passerelle du
  Grand-Pont had a wall right across it and a roof over it (block 974, report 156). The same space is a ring in `collider_patches.json`, or the rider stops at air.
- **A way through a low part** (`passages.py`, "notch" by rule) cuts the low part free to the sky; a wall that goes up more than `TALL` = 6 m over the way
  is cut only up to the headroom, or left whole where it runs along the edge of the way (three houses had lost a strip of front up to the roof).
- **Slopes down to the ground** (`ground_slopes`): below one storey they are the edge of a terrace and get concrete, no tin or tiles (20 houses).
- **Roofs level with the lawn** are kept 0.3 m under it (`sink`: in pieces, below the lowest ground around each; a piece at a step is left out), not dropped, so that no hall under a garden stands open to the sky; they are
  dropped where a stair or a tunnel goes down through them.
- **Low roofs the laser saw** (`seen_roofs.py`, `seen_roofs.bin.gz`): the rule above took the shops along the Avenue Jean-Jacques-Mercier for a lawn. Under a house the
  2 m grid climbs from the lower street to the upper one and passes the roof's height somewhere; that one point decided. Then `open_ground()` cut the outline
  there, `terrain/under_roofs.py` no longer knew the house, and the ground came up for good. Now a roof stays, and its outline too, where the points of 2025
  are filed as building and the ground of 2021 does not lie on it over 5 m or more. `node tools/ground-over-roofs.mjs` lists what is still under the ground. Test: `test/roofs-in-sight.test.js`.
- **Room under awnings**: the top is `AWNING_TOP` = 3.2 m over the pavement; `headroom.mjs` measures the edge over every flight of
  `stairs.json` and every way, and `shopfronts.mjs` drops an awning with less than 2.4 m.
- **Passages behind a front**: one that never comes through the front (`beside_openings` in `signs/build.py`, `clearOf` in
  `shopfronts.mjs`) takes no shop window or name from it. A wall that looks into a passage is no shop front (`in_passage`), and the
  outside of a front follows from the way its ring runs, also where a passage leaves a strip of house thinner than 0.3 m.

## Roofs (`roofs.py`, wave 15)

`roofs.bin.gz` holds one look per building and the parts that stand on its roof; `src/world/buildings/roofs.js` applies
both while the chunks are decoded, so the parts use the buildings' draw calls, shader, shadows and hiding. In a group
`bld` a building then has a second run of triangles: its roof parts.

- **Planes**: coplanar roof triangles of a building. Pitched means steeper than 14 degrees; flat parts get their own look.
- **Material and colour** come from the planes that face the photo's sun, from the brighter half of their pixels (cast shadows
  and moss are the dark tail). Warmth `(R - B) / luminance` separates grey roofs (< 0.08 to 0.12: slate, fibre cement, zinc)
  from tile, and ranks tile from brown to orange. The key colours in `pitched_look()` were set against ground photos.
- **How warm a tiled roof is (w28)**: measured on 50 roofs that street photos show from below. Weathered clay is brown-grey, a quarter warmer than on the aerial photo (`TILE_SAT` 1.25; it was
  2.6, and every old roof came out orange). Between 0.08 and 0.24 of warmth the red decides: slate goes yellowish on the aerial photo, tile red. Six roofs that are slate on a street photo and
  look like tile from above stand in `SLATES`. For level light the game's colour is 0.70 x the colour on the aerial photo (linear), measured on both from the same places.
- **Houses with a model** have the colours of their roofs in the model. `test/hero-roofs.test.js` holds, for 57 places, the colour that the aerial photo gives by the same rules.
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
| `public/data/buildings/roofways.json` | `{version, decks:[{building, way, width, pts:[[x,y,z]…]}], holds:[[building, x, z, dx, dz (cm), foot, height (dm)]…]}` walkways over walkable roofs (added as `kind:'roof'` decks), and walls for what is drawn outside the rings (`holds.mjs`) |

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
