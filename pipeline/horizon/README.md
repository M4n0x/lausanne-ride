# Horizon pipeline (context ring + far backdrop)

Everything beyond the playable core, render-only (no colliders). Runtime: `src/world/horizon/index.js`.

| part | extent (local m) | source | in the game |
|---|---|---|---|
| context ring terrain | x,z ∈ [−5120, 5120], hole where the core is | swissALTI3D 2 m → 10 m grid, RTIN-simplified | `ring.bin.gz` |
| context ring imagery | same | SWISSIMAGE WMTS (LV95 `2056_28`, level 22 = 2.5 m/px) | `ring.webp` 3072², 2.5 m/px inside ±2750 m, ~5.4 m/px outside |
| ring building blocks | ring, centroid outside the core | Overture Maps buildings | `buildings.bin.gz` (≈10 k boxes) |
| far backdrop terrain | x,z ∈ [−65536, 65536] | AWS Terrain Tiles (terrarium PNG, zoom 11 ≈ 52 m) → 64 m grid, RTIN | `far.bin.gz` |
| far backdrop imagery | same | Sentinel-2 cloudless 2016 (EOX), zoom 11 + zoom 12 inside ±24 km | `far.webp` 2048², 32 m/px inside ±16 km |
| Alps Giga-Panorama (front + back) | az 94°–246°, r 10.2–65 km across Lac Léman | IGN France RGE ALTI + MNS DSM + BD ORTHO (Lambert-93) + swisstopo swissALTI3D + swissSURFACE3D + SWISSIMAGE, Blender Cycles 3D conifer forest + stratified cliffs | `alps_{front,back}.bin.gz` + `alps_{front,back}.webp` (8192×640 × 2, ~445 KB total) |

## Regenerate (from the project root)

```sh
# 1. downloads, cached in data-raw/horizon/ (≤ 6 concurrent requests, UA ca-monte-build/0.1)
.venv/bin/python -I pipeline/horizon/fetch.py alti image far sat     # ≈ 100 MB, mostly swissALTI3D
.venv/bin/overturemaps download --bbox=6.567,46.467,6.701,46.561 -f geojson --type=building \
    -o data-raw/horizon/building.geojson                              # ≈ 21 MB (optional blocks)
#    (fetch.py also has an `osm` target, an Overpass fallback for the buildings — unused at the moment)

# 2. rasters + textures (~10 s): data-raw/horizon/build/{ring_h,far_h}.f32, public/data/horizon/{ring,far}.webp
.venv/bin/python -I pipeline/horizon/bake.py

# 3. building boxes (~3 s, optional): data-raw/horizon/build/bld.bin
.venv/bin/python -I pipeline/horizon/buildings.py

# 4. meshes (~2 s): public/data/horizon/{ring,far,buildings}.bin.gz + horizon.json
node pipeline/horizon/build_mesh.mjs        # env: FAR_K, RING_K (error per metre of distance), TRI_BUDGET

# 5. hyper-realistic 2-layer Alps Giga-Panorama (~70 s total with Blender Cycles Metal GPU):
.venv/bin/python -I pipeline/horizon/alps_fetch_bake.py
/Applications/Blender.app/Contents/MacOS/Blender -b --python pipeline/horizon/alps_render_cycles.py
.venv/bin/python -I pipeline/horizon/alps_encode.py
node pipeline/horizon/build_alps_mesh.mjs
```

## The land right round the map (w19)

```sh
export BELT_RAW=<empty folder>; sh pipeline/horizon/belt_fetch.sh $BELT_RAW       # 430 MB: surface model, aerial photo at 1 m, streets
node pipeline/horizon/belt_blocks.mjs $BELT_RAW/blocks.json && .venv/bin/python -I pipeline/horizon/belt_houses.py $BELT_RAW
.venv/bin/python -I pipeline/horizon/belt_cover.py $BELT_RAW                      # before the trees: no stem on a street
.venv/bin/python -I pipeline/horizon/belt_trees.py $BELT_RAW && node pipeline/horizon/belt_pack.mjs $BELT_RAW/trees.json   # 1 min
node pipeline/horizon/belt.mjs                                                    # belt/ -> public/data/horizon, 2 s: all that a rebuild needs
```

`belt/` holds what was measured and is committed. Run `belt.mjs` again after `build_mesh.mjs` (new ground, new blocks: then `belt_blocks.mjs` and `belt_houses.py` first) and after the trees
of the map change (a tree at the edge is not drawn twice; `rebuild.sh city` does that).

- **Trees** (`belt-trees.bin.gz`): surface less ground, green in the photo, not on a house. All of them up to 1.3 km from the map, thinner to 2.5 km. Measured: place, height, width, colour. Guessed: the kind.
  Drawn with the baked pictures of the trees layer (`src/world/trees/materials.js`), one mesh in cells, near ones first.
- **Ground** (`belt-cover.webp`): street, lawn, paving, water at 1 m, up to 780 m from the map, from OpenStreetMap and the photo. No photo in it. Layout: `src/world/horizon/belt-format.js`.
- **Houses**: roof tone and material from the photo with the rules of `../buildings/roofs.py`; walls drawn by lot from the mixture in `../buildings/looks.json` (guessed). A roof under a crown has the tone of another one.
- **Shadows** (`src/world/horizon/shade.js`): one depth picture from the sun, drawn once after loading, read by the ground and the houses of the ring. Trees do not read it.

## How it fits together

- **Seam with the core.** The ring grid points inside the core take the *core heightfield's* display
  height (incl. its 2.5 m lake depression) minus a tuck that grows with depth (0.3 m + 0.25 m per metre,
  max 8 m); triangles more than 30 m inside the core are dropped. Within 70 m of the core edge the RTIN
  is forced to full 10 m resolution, so the ring meets the core edge within centimetres and stays below it.
  The far mesh does the same against the ring (copies the ring's heights in the ring square, lowered by
  15 m inside, −0.3 m on the boundary line, triangles > 100 m inside dropped).
- **Lake.** The ring's lake bed is 2.5 m below 372.13 at the core edge, deepening with distance (max
  −22.5 m); the far lake (DEM cells ≤ 373.3 m connected to the lake off Ouchy) is at 332 m, so the water
  layer's surface wins the depth test even at 15 km. Lake-bed fragments are tinted lake-blue as a fallback
  where the water layer doesn't cover them.
- **Earth curvature.** The far heights include the curvature + refraction drop `d²/2R·(1−0.13)` relative to
  the core (≈ 140 m at 45 km), never pushing land below the shoreline. The shader undoes it for the snow line.
- **RTIN.** Martini-style right-triangle hierarchy; error normalised by a per-vertex tolerance
  `max(1 m, FAR_K · distance to the core)` (far) / `max(0.35 m, RING_K · distance)` (ring), so detail
  follows screen-space error from inside the core. Vertices are grid indices (u16) + height (u16) + normal
  (2 × i8); buffers are meshopt-encoded (decoded with three's `meshopt_decoder.module.js`) and gzipped.
- **Textures** are stored with a piecewise-linear warp (knots in `horizon.json`, applied per fragment) so
  texels are concentrated near the core. Sentinel-2 is colour-matched to the graded SWISSIMAGE
  (per-channel 5–95 % percentiles over the ring's land) and desaturated 15 %.
- **Shading.** Far: Sentinel-2 colour + stylised rock on steep slopes above ~1500 m and snow above ~1850 m
  (noise-broken, cliffs stay dark), distance desaturation toward blue-grey, own aerial-perspective haze
  (thinner with altitude) whose colour follows `scene.fog` and which matches the scene fog near the ring.
  Ring: SWISSIMAGE graded like the core terrain, fading into the far imagery over its outer 700 m.

## Attribution (credits)

- © swisstopo — swissALTI3D, SWISSIMAGE (already in the credits)
- Terrain Tiles on AWS (Mapzen/Tilezen terrarium): sources incl. SRTM (NASA), EU-DEM (Copernicus,
  produced with funding by the EU), ETOPO1, GMTED; see https://github.com/tilezen/joerd/blob/master/docs/attribution.md
- Sentinel-2 cloudless 2016 — https://s2maps.eu by EOX IT Services GmbH (contains modified Copernicus
  Sentinel data 2016), CC BY 4.0
- Overture Maps Foundation — buildings (CDLA-Permissive-2.0; ODbL where derived from OpenStreetMap)
- IGN France (Géoplateforme `data.geopf.fr`) — RGE ALTI, MNS, BD ORTHO (Licence Ouverte Etalab 2.0)
- © swisstopo — swissSURFACE3D Raster (Alpine forest canopy)
