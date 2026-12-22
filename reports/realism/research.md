# Realism research: open data to close the gap with reality

*Research agent, 2026-12-22. No code was changed. Everything below was checked live today, either with `curl` against the endpoints or on the providers' pages. The sizes are real byte counts from HEAD requests or samples, unless they are marked as estimates.*

Core area: LV95 E 2537000–2539500, N 1150250–1153250. That is 2.5 × 3 km = 7.5 km², covered by the twelve 1 km tiles 2537–2539 × 1150–1153.
Local frame: x = E − 2538250, z = 1151750 − N, y = metres a.s.l.

## TL;DR: ranking by realism gain per effort

The game is a browser game: it must load in under 20 s and stay at about 250 draw calls.

| # | Option | Gain | Effort | Download cost | Verdict |
|---|---|---|---|---|---|
| 1 | **LiDAR nDSM** (swissSURFACE3D Raster 2025, 0.5 m, minus swissALTI3D) for true tree positions, heights and crown sizes, plus hedges and roof furniture | ★★★★ | low: the tree team already fetches these tiles (`pipeline/trees/fetch_dsm.sh`) | ~0 (only instances are baked) | **Do it.** Extend it to hedges, the crown footprint per tree, and roof check-heights for buildings |
| 2 | **SWISSIMAGE 10 cm streamed at runtime** from `wmts.geo.admin.ch` (3857 z20 or 2056 level 28), within about 150 m of the player only | ★★★★ for ground, roofs, road markings, paving, manholes, café terraces | low to medium: tile cache, plus blending over the baked 25 cm chunks | ~2 MB in the player's radius; 0 MB in the repo; loads after `ready` | **Do it.** CORS `*` is verified. Fair use covers web apps averaging up to 20,000 users a day |
| 2b | *Alternative:* pre-bake 10 cm along a 60 m corridor | same | medium | **~13 MB** for primary and secondary streets (0.87 km²); **~37 MB** if tertiary, pedestrian and living streets are added (2.46 km²) | Only if the project needs to work offline or be deterministic. Ship the primary/secondary set at most |
| 3 | **Reality-check reference set** (31 Commons photos at 11 spots, with `ref-views.json`) for side-by-side QA | ★★★ (every team aims at the right target) | done | 0 (git-ignored) | **Use now:** `node tools/shot.mjs --views reports/realism/ref-views.json` |
| 4 | **Panoramax street-level photos** (CC BY-SA 4.0, 2,777 images in the core area, mostly 2024) to sample façade colours and plaster/molasse albedo, per building or per street | ★★★ (colours stop being guesses) | medium: an offline pipeline that projects images onto footprints and takes the median colour | ~0 (a colour per building) | **Do it as a colour source.** Not as textures: the share-alike licence would apply to the textures, and the images contain people, cars and blur |
| 5 | **Poly Haven "Ouchy Pier" HDRI** (CC0, 21k, shot on site, December 2022) as a light and colour reference for the sky team | ★★ | very low | reference only | **Use as a reference** for the lake's tone and the haze. It is a winter, partly cloudy sky, so it does not match the §9 summer late afternoon. Don't ship it as the environment map |
| 6 | **swissSURFACE3D point cloud** (COPC LAZ 2025, ~25 pts/m²) for roof details, dormers and chimneys, the bridge underside, and the bridge arches | ★★ | high | 1.62 GB raw for the 12 tiles (build-time only) | Later. Sample the hero zones only (cathedral, Grand-Pont, Escaliers) |
| 7 | swisstopo 3D Tiles (`vegetation.3d`, `swissbuildings3d.3d`) | ★ | – | – | No. They are untextured and duplicate data we already have |
| 8 | Textured photogrammetric mesh of Lausanne | – | – | – | **No open one exists** (see Q1). Google and Cesium photorealistic tiles are not open data and are incompatible with our pipeline |

Biggest leverage, in order:
1. **The ground and roofs at street level.** 25 cm imagery smears when the player is on a bike; 10 cm streamed tiles fix this.
2. **Tree placement and size.** LiDAR fixes it.
3. **Façade colour per building.** Panoramax fixes it.
4. **Calibrating against photos.** The reference set provides it.

There is no open textured mesh to shortcut any of this.

---

## Q1. Is there an open textured 3D mesh of Lausanne?

**No.** I found no open textured photogrammetric mesh, and no open oblique imagery, for Lausanne.

| Source | What exists | Licence | Usable? |
|---|---|---|---|
| **Ville de Lausanne** (Service du cadastre, [geodonnees-acquisition-utilisation](https://www.lausanne.ch/prestations/cadastre/geodonnees-acquisition-utilisation.html), [images aériennes](https://www.lausanne.ch/prestations/cadastre/images-aeriennes.html)) | Communal LiDAR (2019, MNT/MNS), a municipal orthophoto of about 10 cm, and drone surveys (Pix4D: orthophoto and point clouds). None of it is published as a 3D mesh. A city news item (~2018) says the commune has *no systematic 3D model of buildings*. Its only dataset on opendata.swiss is a 2019 LiDAR hillshade. | Base geodata are ordered through **viageo.ch**. "Redistribution to third parties or commercial use strictly prohibited", with the credit "© Service du cadastre de la Commune de Lausanne" | **No.** These are not open data, and redistribution is forbidden. A static site redistributes everything it ships |
| **Canton de Vaud** (geo.vd.ch, ASIT-VD / viageo.ch) | More than 150 products on ASIT. These include height models (MNH) derived from swisstopo LiDAR, and 3D geological models. There is **no textured city mesh** in the catalogue. | Mixed: cantonal OGD for some products, contracts for others | No mesh. The MNH duplicates swisstopo's nDSM, so use the federal source |
| **swisstopo** | swissBUILDINGS3D 3.0 (LOD2, which we already use), swissTLM3D, a 3D Tiles service ([docs](https://docs.geo.admin.ch/visualize-data/3d-tiles.html): `ch.swisstopo.swissbuildings3d.3d`, `ch.swisstopo.swisstlm3d.3d`, `ch.swisstopo.vegetation.3d`, `ch.swisstopo.swissnames3d.3d`; CORS `*` verified). The tiles are **untextured** (the Cesium viewer drapes SWISSIMAGE on the terrain only). swisstopo publishes no oblique imagery and no mesh. | OGD, free use with "© swisstopo" | No mesh. The tiles add nothing to the data we already have |
| **Uzufly** ([Nord lausannois twin](https://www.jouxtens-mezery.ch/N1627/uzufly.html), Ouest lausannois, Prilly) | A commercial photogrammetric digital twin, commissioned by the surrounding communes. It doesn't cover the Lausanne core. | Proprietary | No |
| **EPFL Lausanne 4D / Time Machine** | Historical reconstructions, and photogrammetry of the 1638 relief model | Research | No (not present-day) |
| **Canton de Genève (SITG)** | An open textured photomesh (2019 nadir and oblique flight) | OGD | It shows the kind of product a mesh would be, **but it covers Geneva only**. Worth watching in case Vaud ever follows |
| **Google Photorealistic 3D Tiles** ([policies](https://developers.google.com/maps/documentation/tile/policies)) | A high-quality mesh of Lausanne | Proprietary. It needs an API key and billing. Its rules: "must not pre-fetch, index, store, or cache any Content", "Don't create content based on Google Maps Content", and no tracing or extraction. The Google logo and attributions must stay visible. Clients must honour Cache-Control | **Not compatible.** We can't bake it, can't align our physics or roads to it, and the key would be exposed on a static site. It could at best be a runtime-only backdrop, which is against the spirit of the project |
| **Cesium ion** (which re-serves the Google tiles) | Same content | Google's terms, plus the ion account terms (the free Community tier is non-commercial and quota-limited) | Same verdict |

---

## Q2. SWISSIMAGE 10 cm

**Runtime streaming works.** I tested it today with `curl -sI -H "Origin: https://m4n0x.github.io"`:

```
GET https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/20/543615/370840.jpeg
HTTP/2 200 · content-type: image/jpeg · access-control-allow-origin: * 
access-control-allow-methods: GET, HEAD, OPTIONS · cache-control: public, max-age=3600, s-maxage=31556952 (CloudFront, ZRH)
```

- **Native LV95 grid.** The URL is `…/ch.swisstopo.swissimage/default/current/2056/{level}/{col}/{row}.jpeg`, on the 2056_28 matrix set. Level 27 is 0.25 m/px (what we bake today); **level 28 is 0.10 m/px** (scale denominator 357.14). Each tile is 256 × 256 px, which covers 25.6 m at level 28. The tile origin is E 2420000 / N 1350000, so col = (E − 2420000)/25.6 and row = (1350000 − N)/25.6. Level 28 is also served with CORS `*`. Tile level 28 / col 4612 / row 7693 (the old town) was checked visually: it is real 10 cm detail (road markings, cars, roof tiles).
- **Web Mercator.** The 3857 grid stops at z20, which is about 0.103 m/px at 46.5° N; z21 returns 400.
- **Only one time is published,** `current`. The imagery in our area is the **2023** flight: the STAC `swissimage-dop10` items for our tiles are dated 2023 (an earlier 2020 flight also exists). Because only "current" is available, the imagery will change when swisstopo re-flies Vaud. If streamed tiles and the baked 25 cm chunks come from different flights, the colours may not match. Check the release dates, or bake both from STAC.
- **Tile weight.** I sampled 36 z20 tiles over the centre: 18.4 KB on average (14.9–22.9 KB) as JPEG, which is about 26 MB/km². A 150 m radius around the player is about 0.07 km², so **about 100 tiles or 2 MB**, refreshed as the player rides. At 15 km/h on a bike that is about 4 new tiles per second at most: trivial.
- **Terms.**
  - The [swisstopo OGD terms](https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices) say the data "may be used, distributed and made accessible", including commercially. The source reference "© swisstopo" is mandatory; it is already in ARCHITECTURE §10.
  - The [FSDI general terms](https://www.geo.admin.ch/en/general-terms-of-use-fsdi) add: no registration and free of charge; access may be restricted after excessive use; "integration of geoservices in web applications with an average of 20,000 users per day … corresponds to fair use"; and avoid bot scraping, using the download service (STAC) for offline databases. The numeric per-service request table is an image and isn't machine-readable. On 2025-01-01 the limits were "doubled".
  - The service is best effort (98% availability), so **fall back to the baked 25 cm** when a tile fails.
- **Bulk alternative (STAC).** `ch.swisstopo.swissimage-dop10` has 1 km GeoTIFF COGs: about **56 MB per tile, 667 MB for our 12 tiles** (2023). That is for build-time baking only. CORS is `*`, so a browser could even read the COGs with range requests, but WMTS is simpler.

**Pre-bake cost for a 60 m corridor (±30 m).** I measured this from `public/data/roads/roads.json`, rasterised at 2 m and excluding tunnels:

| Streets | Length | Corridor area | Raw WMTS JPEG (26 MB/km²) | WebP at our current quality (estimate) |
|---|---|---|---|---|
| primary + secondary | 16.1 km | 0.87 km² | ~23 MB | **~13 MB** |
| + tertiary, pedestrian, living_street | 57.8 km | 2.46 km² | ~64 MB | **~37 MB** |

How the WebP estimate is derived: the current `imagery/high` set is 18.3 MB for 7.5 km² at 0.244 m/px. Going to 10 cm multiplies the pixel count by 6.25, and the corridor fraction is then applied. Even at 13 MB, a pre-bake must load after `ready`, by proximity. **Recommendation:** stream at runtime with a small LRU cache (about 300 tiles, decoded into a 4096² atlas or array texture), blended over the 25 cm chunk within about 120 m of the camera. Keep a pre-baked 10 cm set only for the boot spot at Ouchy (about 0.05 km², ~1 MB), so the first ride frame is sharp even offline.

---

## Q3. LiDAR: swissSURFACE3D and vegetation

STAC root: `https://data.geo.admin.ch/api/stac/v0.9/collections/{id}/items?bbox=6.612,46.503,6.646,46.531`. All assets are served from `data.geo.admin.ch` with CORS `*` (verified). The STAC licence field says "proprietary", with a link to the [OGD conditions](https://www.swisstopo.admin.ch/ogd-conditions): free use with attribution.

| Collection | Our tiles (2537–2539 × 1150–1153) | Format | Resolution | Size for the 12 tiles |
|---|---|---|---|---|
| `ch.swisstopo.swisssurface3d-raster` (DSM) | **2025** for all 12 (2019 also available) | GeoTIFF COG, plus xyz.zip | 0.5 m | **134 MB** (about 11 MB per tile) |
| `ch.swisstopo.swisssurface3d` (point cloud) | **2025** for all 12 (2019 also available) | **COPC LAZ 1.4**, point format 6 (**no RGB**), LV95 / LN02 heights (z matches lake level 372 m) | 25.4 M points/km² (19.1 M first returns), so **~25 pts/m²** | **1.62 GB** (about 135 MB per tile) |
| `ch.swisstopo.swissimage-dop10` | 2023 | GeoTIFF COG | 0.1 m (and 2 m) | 667 MB |
| `ch.bafu.landesforstinventar-vegetationshoehenmodell` (NFI vegetation height model) | Yearly national mosaics, 2009–2025 (stereo image matching) | GeoTIFF, one national file per year | 1 m | Large national file; window reads through COG |
| `ch.swisstopo.swissbuildings3d_3_0` | 2020 | gdb/dwg/CityGML | LOD2 | already used |

Sample tile: `swisssurface3d_2025_2538-1151_2056_5728.copc.laz`, read through an HTTP range request on its header. It has 25,422,320 points in z 372.7–526.2 m and was written by rapidlasso las2las 231204. The returns per point are 19.1 M / 4.7 M / 1.3 M / 0.26 M / 0.03 M.

**Fitness for our uses:**

- **Tree positions and heights: excellent.** A 2025 nDSM (DSM − swissALTI3D, 0.5 m) with local maxima and watershed segmentation gives the stem position to about 1 m, the height to about 0.5 m, and the crown radius. `pipeline/trees/lidar.py` and `fetch_dsm.sh` already do this. Two upgrades:
  1. Use the **point cloud class 3/4/5 (vegetation)** instead of masking buildings out of the DSM. This separates trees from roofs and awnings, and from cars under trees.
  2. Use the first-to-last return spread as a crown-density cue: about 4.7 M second returns per km² show where the canopy is see-through.
- **NFI vegetation height model:** older and coarser (1 m, from image matching). Use it only as a cross-check.
- **swissTLM3D single trees** (`EO_Einzelbaum_Gebuesch` point objects, which `ch.swisstopo.vegetation.3d` renders as 3D Tiles): sparse and generic (no per-tree height). Its only use is to label rows and avenues.
- **Building details:**
  - **Dormers, chimneys, roof terraces, rooftop vents:** visible in the 0.5 m DSM. A dormer is about 1.5–3 m and spans several pixels. Comparing the DSM with the LOD2 roof surface gives "missing roof furniture" blobs to instance (chimneys, dormers, HVAC). swissBUILDINGS3D 3.0 already models some roof superstructures, so compare before building anything.
  - **Balconies and façade relief:** the nadir DSM cannot capture them; overhangs are hidden under the roof eaves. The point cloud has some oblique façade returns at the strip edges, but at about 25 pts/m² on roofs, the vertical façades get only a few points per m², with gaps. That is not enough to model balconies reliably. Generate them procedurally from building class and age, calibrated on the Panoramax and Commons photos.
  - **Bridge arches and undersides** (Grand-Pont, Pont Chauderon) and the **Escaliers' roof:** point cloud classes 17 (bridge) and 6 (building) give their true profile. This is worth a one-off extraction for the hero meshes.

---

## Q4. Street-level imagery

| Source | Licence | Coverage in the core area | Access | Static-site use |
|---|---|---|---|---|
| **Panoramax** ([api.panoramax.xyz](https://api.panoramax.xyz/api/search?bbox=6.612,46.503,6.646,46.531&limit=100); images on panoramax.openstreetmap.fr) | **CC BY-SA 4.0** (all 2,777 images queried) | **2,777 images**: 2023: 363, **2024: 2,375**, 2026: 36. Flat phone and action-cam frames, no 360° | Open STAC-like API, no key; image CORS `*` | Good for an **offline pipeline**: per-building façade colour and albedo, window rhythm, shopfront and awning colour, street furniture inventory. Avoid shipping the pixels as textures: share-alike would apply to the derived textures, and the frames contain faces, plates and motion blur. Colours extracted as statistics are a safe "use of facts" |
| **Mapillary** | Images are **CC BY-SA 4.0** under Mapillary's terms (the services themselves are licensed under revocable terms) | Dense in Lausanne (not counted: it needs a token) | API v4 **needs an access token** (client token), so it can't be used anonymously from a static site without exposing one | Same use as Panoramax, at build time with a private token. Attribution: "Images from Mapillary, CC BY-SA, by @user". Second choice behind Panoramax |
| **Wikimedia Commons** | Per file (CC0 / BY / BY-SA) | Good at landmarks, weak in ordinary streets | Open API (it rate-limits to 429 under parallel load) | Reference set (below). CC0 or CC BY files could serve as decals for hero details (painted portal, fountain statue), with attribution |

**Recommended pipeline** (a build-time Python step, a few hours of work):
1. Query Panoramax around each footprint.
2. For each image, use the camera pose (`view:azimuth`, the position, and the FOV from EXIF) and the LOD2 walls to cast façade rays.
3. Sample the median sRGB in shadow-free regions. Pick those by checking that the sun was not behind the camera, using the shot time.
4. Convert to linear and white-balance against the asphalt, a grey reference of about 0.08–0.10.
5. Write `buildings/colors.bin`: 3 bytes per building, about 15 KB.

Because the scene geometry is known, the output is the real colour of every façade along the ridden streets.

---

## Q5. Reality-check reference set

- **Files.** There are 31 photos (1600 px, CC0, CC BY or CC BY-SA, all with attribution below) in `reports/realism/ref/`, which is git-ignored and 16 MB. Views are in `reports/realism/ref-views.json`, one per photo, named like the files.
- **Run:**
  ```
  npm run dev   # or the static server
  node tools/shot.mjs --url "http://127.0.0.1:5173/?skipIntro" --views reports/realism/ref-views.json --outdir reports/realism/shots/ --size 1600x1067
  ```
- **Caveats.**
  - The game camera has a fixed **vertical FOV of 60°**, which is about 82° horizontal at 3:2 and 91° at 16:9. Many photos are 45–75° horizontal, so the game frame shows more. Crop it to the photo, or let shot.mjs accept an optional `fov` (each record's `hfov_deg` is below).
  - Cameras were placed from:
    - Commons camera coordinates, where present
    - OSM, the orthophoto and the heightfield
    - judgement, by eye

    `cam_confidence` says how reliable each one is. Expect to nudge the `low` views by 5–20 m or a few degrees after the first shot.
  - Standing shots use y = ground + 1.7 from `public/data/terrain/height.bin`. The Grand-Pont deck is about 492.4 m (from `bridges.json`), not the 485 m of the landmark.
  - The **target light** of §9 is a late summer afternoon with the sun at the south-west. The best matches are `ouchy-2` (17:33, September), `ouchy-3` and `navigation-1…3` (August, around 17:20–18:00), `grand-pont-1` (16:24, July), `gare-2` and `gare-3` (16:45, September), and `cathedral-south-1` (golden hour). The winter and overcast photos (`gare-1`, `flon-2`, `palud-2`, `from-lake-1`) are for checking geometry and colour, not light.
  - Coverage is thin for **Avenue d'Ouchy** above z ≈ 660 and for the **Esplanade du Flon** in summer. Use Panoramax (2024) there.
  - Place de la Gare has been a construction site since 2024. The photos show it before the works.

### Reference photos and views

#### Ouchy quay + Château d'Ouchy

| view | photo (Commons) | author · licence | date · season · light | hFOV | cam [x,y,z,tx,ty,tz] | conf. |
|---|---|---|---|---|---|---|
| `ouchy-1` | [Château d'Ouchy on Lac Leman 01.jpg](https://commons.wikimedia.org/wiki/File%3ACh%C3%A2teau_d%27Ouchy_on_Lac_Leman_01.jpg) | Kritzolina · CC BY-SA 4.0 | 2023-10-09 12:01 · autumn (Oct), full foliage · midday (12:01), sun from S behind camera | 60° | `[-430.0, 375.8, 985.0, -480.0, 382.0, 790.0]` | medium |
|  | ↳ *Across the Vieux-Port basin looking N-NW: château + medieval tower at left, Place du Port hotels and plane-tree row right. Compare water reflections/colour, buoys, quay wall, tree row, red-brown glazed roofs, white molasse/limestone façades.* |||||| 
| `ouchy-2` | [Château d'Ouchy 02.JPG](https://commons.wikimedia.org/wiki/File%3ACh%C3%A2teau_d%27Ouchy_02.JPG) | Paebi · CC BY-SA 4.0 | 2014-09-26 17:33 · late summer (Sept) · late afternoon (17:33), warm low sun from WSW, frontlit — matches §9 lighting | 60° | `[-560.0, 376.5, 885.0, -515.0, 388.0, 835.0]` | medium |
|  | ↳ *Château SW façade from the lakeside quay: grey-white stone, patterned red/brown glazed tile roof, dormers, glass veranda, stone retaining wall, hedges, benches, lamp post. Best match for the target light.* |||||| 
| `ouchy-3` | [Chateau d'Ouchy @ Lausanne (36106169183).jpg](https://commons.wikimedia.org/wiki/File%3AChateau_d%27Ouchy_%40_Lausanne_%2836106169183%29.jpg) | Guilhem Vellut from Annecy, France · CC BY 2.0 | 2017-08-28 17:18 · late summer (Aug) · late afternoon (17:18), sun from W | 70° | `[-600.0, 375.5, 905.0, -525.0, 385.0, 840.0]` | low |
|  | ↳ *Wider view along the quay promenade: château, hedge/lawn, asphalt promenade with lamps, Place du Port buildings far right. Compare promenade surface, hedges, scale of trees.* |||||| 

#### Place de la Navigation

| view | photo (Commons) | author · licence | date · season · light | hFOV | cam [x,y,z,tx,ty,tz] | conf. |
|---|---|---|---|---|---|---|
| `navigation-1` | [Place de la Navigation @ Ouchy @ Walk along Lac Léman @ Lausanne (36086265504).jpg](https://commons.wikimedia.org/wiki/File%3APlace_de_la_Navigation_%40_Ouchy_%40_Walk_along_Lac_L%C3%A9man_%40_Lausanne_%2836086265504%29.jpg) | Guilhem Vellut from Annecy, France · CC BY 2.0 | 2017-08-28 17:58 · late summer (Aug) · early evening (17:58), sun from W/left | 60° | `[-600.0, 376.5, 845.0, -585.0, 392.0, 770.0]` | low |
|  | ↳ *North side of the square: ornate former Lausanne-Ouchy company building with clock turret, plane trees, flag poles, tram-style kiosks. Compare paving tone, tree canopy, ochre/cream façade and patterned roof.* |||||| 
| `navigation-2` | [Place de la Navigation @ Ouchy @ Walk along Lac Léman @ Lausanne (36749871382).jpg](https://commons.wikimedia.org/wiki/File%3APlace_de_la_Navigation_%40_Ouchy_%40_Walk_along_Lac_L%C3%A9man_%40_Lausanne_%2836749871382%29.jpg) | Guilhem Vellut from Annecy, France · CC BY 2.0 | 2017-08-28 18:01 · late summer (Aug) · early evening (18:01) | 65° | `[-640.0, 377.1, 800.0, -680.0, 376.0, 900.0]` | low |
|  | ↳ *Open grey stone-slab square with tall sail-shaped lamp masts, marina masts and the Savoy Alps across the lake. Compare paving, haze over lake, Alps silhouette/colour.* |||||| 
| `navigation-3` | [Place de la Navigation @ Ouchy @ Walk along Lac Léman @ Lausanne (36780933201).jpg](https://commons.wikimedia.org/wiki/File%3APlace_de_la_Navigation_%40_Ouchy_%40_Walk_along_Lac_L%C3%A9man_%40_Lausanne_%2836780933201%29.jpg) | Guilhem Vellut from Annecy, France · CC BY 2.0 | 2017-08-28 17:59 · late summer (Aug) · early evening (17:59), backlit (sun in frame) | 65° | `[-620.0, 376.9, 815.0, -760.0, 380.0, 840.0]` | low |
|  | ↳ *Backlit toward the western marina: tests sun glare, haze, paving specular sheen, silhouettes of masts/lamps.* |||||| 

#### Avenue d'Ouchy

| view | photo (Commons) | author · licence | date · season · light | hFOV | cam [x,y,z,tx,ty,tz] | conf. |
|---|---|---|---|---|---|---|
| `av-ouchy-1` | [Chateau d'ouchy 03.JPG](https://commons.wikimedia.org/wiki/File%3AChateau_d%27ouchy_03.JPG) | Sailko · CC BY 3.0 | 2014-05-21 17:40 · spring (May) · late afternoon (17:40), overcast-bright | 50° | `[-518.0, 380.4, 712.0, -512.0, 392.0, 826.0]` | medium |
|  | ↳ *Looking S down the bottom of Avenue d'Ouchy to the medieval tower (ivy) and château: 5–6 storey 1900s apartment blocks with balconies, trolleybus wires, parked cars, road markings.* |||||| 
| `av-ouchy-2` | [Lausanne - Lake Side - Vaud, Switzerland - panoramio (86).jpg](https://commons.wikimedia.org/wiki/File%3ALausanne_-_Lake_Side_-_Vaud%2C_Switzerland_-_panoramio_%2886%29.jpg) | Patrick Nouhailler's photos (Panoramio) · CC BY-SA 3.0 | Taken on 23 July · summer (July) · morning, sun from E lighting W-side façades | 60° | `[-512.0, 382.3, 680.0, -530.0, 392.0, 750.0]` | medium |
|  | ↳ *Lower Avenue d'Ouchy looking S: cream/ochre stucco blocks with mansard roofs and patterned slate, shopfronts (Coop), lime trees, parked cars, overhead wires. Camera coordinate from Commons.* |||||| 

#### Place de la Gare

| view | photo (Commons) | author · licence | date · season · light | hFOV | cam [x,y,z,tx,ty,tz] | conf. |
|---|---|---|---|---|---|---|
| `gare-1` | [Vue-ensemble-gare-de-lausanne.jpg](https://commons.wikimedia.org/wiki/File:Vue-ensemble-gare-de-lausanne.jpg) | Remontees · CC BY-SA 4.0 | 2020-02-28 13:02 · winter (late Feb) · midday (13:02), sun south behind the building, facade in shade | 75° | `[-392, 451.0, -382, -368, 456, -345]` | medium |
|  | ↳ *Station facade molasse/limestone colour, slate/dark roofs, trolleybus wires, roundabout fountain, asphalt tone; facade backlit* |||||| 
| `gare-2` | [Batiment-voyageurs-gare-de-lausanne.jpg](https://commons.wikimedia.org/wiki/File:Batiment-voyageurs-gare-de-lausanne.jpg) | Remontees · CC BY-SA 4.0 | 2021-09-24 16:44 · early autumn (24 Sep) · late afternoon (16:44), low sun from WSW behind camera | 80° | `[-470, 449.6, -372, -375, 455, -348]` | low |
|  | ↳ *Long facade receding east, canopy, road-works barriers (2021), shadow length/colour, sky gradient* |||||| 
| `gare-3` | [Facade-gare-lausanne.jpg](https://commons.wikimedia.org/wiki/File:Facade-gare-lausanne.jpg) | Remontees · CC BY-SA 4.0 | 2021-09-24 16:52 · early autumn (24 Sep) · late afternoon (16:52) | 70° | `[-322, 450.5, -358, -400, 456, -347]` | low |
|  | ↳ *Close facade: stone texture, window rhythm (~1.2x1.6 m), glazed canopy, sidewalk* |||||| 

#### Esplanade du Flon

| view | photo (Commons) | author · licence | date · season · light | hFOV | cam [x,y,z,tx,ty,tz] | conf. |
|---|---|---|---|---|---|---|
| `flon-1` | [MÀD Club Lausanne.jpg](https://commons.wikimedia.org/wiki/File:MÀD_Club_Lausanne.jpg) | Gzzz · CC BY-SA 4.0 | 2020-04-13 13:27 · spring (13 Apr) · early afternoon (13:27), clear | 70° | `[-500.7, 481.2, -816.4, -514, 489, -860]` | medium |
|  | ↳ *Painted former warehouse (MAD), paved esplanade colour, young trees, benches, glass offices left; Commons camera coord used* |||||| 
| `flon-2` | [Esplanade du Flon-01.jpg](https://commons.wikimedia.org/wiki/File:Esplanade_du_Flon-01.jpg) | MHM55 · CC BY-SA 4.0 | 2024-02-15 09:38 · winter (15 Feb), leafless trees · morning (09:38), overcast-bright | 90° | `[-452, 481.2, -788, -540, 484, -808]` | low |
|  | ↳ *Chariot transbordeur artwork, esplanade paving, tree planters, Pepinieres lace facade at back* |||||| 

#### Grand-Pont

| view | photo (Commons) | author · licence | date · season · light | hFOV | cam [x,y,z,tx,ty,tz] | conf. |
|---|---|---|---|---|---|---|
| `grand-pont-1` | [Grosse Brücke (Grand Pont).JPG](https://commons.wikimedia.org/wiki/File:Grosse_Brücke_(Grand_Pont).JPG) | Geri340 · CC BY-SA 3.0 | 2013-07-06 16:24 · summer (6 Jul) · late afternoon (16:24), sun from W lighting the arch faces | 75° | `[-259.4, 482.1, -700.4, -217, 487, -736]` | medium |
|  | ↳ *Arch masonry (dark grey stone), arcade depth/shadow, flags on parapet, Place de l'Europe paving, cathedral on skyline; Commons camera coord used* |||||| 
| `grand-pont-2` | [Losanna, cavalcavia (Grand Pont).JPG](https://commons.wikimedia.org/wiki/File:Losanna,_cavalcavia_(Grand_Pont).JPG) | Sailko · CC BY 3.0 | 2014-05-21 14:26 · spring (21 May) · early afternoon (14:26) | 45° | `[-318, 495.3, -668, -215, 486, -738]` | low |
|  | ↳ *Frontal arches with cathedral centred above old-town roofs; roof colours, facade palette, haze* |||||| 
| `grand-pont-3` | [Lausanne Grand Pont.JPG](https://commons.wikimedia.org/wiki/File:Lausanne_Grand_Pont.JPG) | Wallisersoul · CC BY-SA 3.0 | 2011-10-26 · autumn (26 Oct) · daylight, overcast | 30° | `[-250, 496.7, -676, -225, 482, -735]` | low |
|  | ↳ *Close-up under the arches: rough stone piers, pier capitals, road under the bridge, pedestrian bridge above* |||||| 

#### Place Saint-François

| view | photo (Commons) | author · licence | date · season · light | hFOV | cam [x,y,z,tx,ty,tz] | conf. |
|---|---|---|---|---|---|---|
| `st-francois-1` | [UBS et église place Saint-François.jpg](https://commons.wikimedia.org/wiki/File:UBS_et_église_place_Saint-François.jpg) | Gzzz · CC BY-SA 4.0 | 2020-07-13 14:46 · summer (13 Jul) · afternoon (14:46), clear, high sun | 60° | `[-150.4, 494.4, -607, -40, 500, -588]` | medium |
|  | ↳ *Square looking east to church: colonnade of Hotel des Postes/UBS, trolley wires, church roof tiles + green spire; Commons camera coord used* |||||| 
| `st-francois-2` | [Vue de l'église réformée Saint-François (Lausanne), avril 2019.jpg](https://commons.wikimedia.org/wiki/File:Vue_de_l'église_réformée_Saint-François_(Lausanne),_avril_2019.jpg) | Benoît Prieur · CC0 | 2019-04-13 16:03 · spring (13 Apr), trees budding · late afternoon (16:03), partly cloudy | 85° | `[-148.2, 494.3, -622.9, -70, 506, -608]` | medium |
|  | ↳ *Church west front molasse, terracotta roof, copper spire; road surface; Commons camera coord used* |||||| 
| `st-francois-3` | [Banques Saint-François Lausanne (1).jpg](https://commons.wikimedia.org/wiki/File:Banques_Saint-François_Lausanne_(1).jpg) | Gzzz · CC BY-SA 4.0 | 2020-07-13 15:07 · summer (13 Jul) · afternoon (15:07), clear | 95° | `[80, 497.8, -570.9, -60, 500, -562]` | medium |
|  | ↳ *South side looking west: BCV palace limestone, mansard slate roofs, street furniture; Commons camera coord used* |||||| 

#### Place de la Palud + Fontaine de la Justice

| view | photo (Commons) | author · licence | date · season · light | hFOV | cam [x,y,z,tx,ty,tz] | conf. |
|---|---|---|---|---|---|---|
| `palud-1` | [Losanna, place de la palude 03.JPG](https://commons.wikimedia.org/wiki/File:Losanna,_place_de_la_palude_03.JPG) | Sailko · CC BY 3.0 | 2014-05-21 14:25 · late spring (21 May 2014) · early afternoon, 14:25, sun high from SW | 70° | `[-55, 494.6, -866, -56, 497.5, -835]` | medium |
|  | ↳ *Fountain painted column (blue/red/gold Justice statue) and red geranium basin; cobbled paving with circular stepped base; façades in cream/ochre plaster with grey molasse ground floors, orange shop awnings; Hôtel de Ville clock tower with green cupola at the back. Compare sun-lit vs shaded plaster tones and awning colours. Camera north of the fountain looking south down towards Rue du Pont; orientation inferred from the orthophoto and the Amavita/Horloge positions in OSM.* |||||| 
| `palud-2` | [20170811 025 lausanne.jpg](https://commons.wikimedia.org/wiki/File:20170811_025_lausanne.jpg) | Jean Housen · CC BY-SA 4.0 | 2017-08-11 10:13 · summer (11 Aug 2017) · morning, 10:13, overcast/light rain | 65° | `[-66, 492.4, -845, -41, 497.0, -843.5]` | medium |
|  | ↳ *Diffuse-light reference: fountain in front of the Guillaud/Bulgari block; cobble pattern, stone fountain basin, west-facing plaster façades with wrought-iron balconies and dormers. Good for albedo checks without hard shadows. Camera west of the fountain looking east at the east-side block.* |||||| 
| `palud-3` | [Pl palud lausanne 6.jpg](https://commons.wikimedia.org/wiki/File:Pl_palud_lausanne_6.jpg) | Abxbay · CC0 | 2024-05-11 12:59 · spring (11 May 2024) · midday, 12:59, clear blue sky | 65° | `[-74.5, 493.8, -872.7, -84, 503.0, -850]` | medium |
|  | ↳ *Hôtel de Ville Renaissance façade: grey-green molasse, ground-floor arcades, clock tower and roof dormers, brown tile roof. Check molasse colour and arcade depth. Camera position from the Commons camera coordinates (46.52204, 6.63293); looking up SSW at the town hall façade.* |||||| 

#### Escaliers du Marché

| view | photo (Commons) | author · licence | date · season · light | hFOV | cam [x,y,z,tx,ty,tz] | conf. |
|---|---|---|---|---|---|---|
| `escaliers-1` | [Escaliers du March%C3%A9 Lausanne juillet 2020.jpg](https://commons.wikimedia.org/wiki/File:Escaliers_du_March%C3%A9_Lausanne_juillet_2020.jpg) | Gzzz · CC BY-SA 4.0 | 2020-07-13 14:28 · summer (13 Jul 2020) · early afternoon, 14:28, clear | 70° | `[-14.3, 498.5, -871.1, 4, 505, -893]` | high |
|  | ↳ *Bottom of the lower flights from Place de la Palud: covered timber stair with brown tile roof, tall narrow house fronts in mixed plaster colours (salmon, cream, white, green shutters), cobbles. Compare roof timber colour and the street wall heights. Camera position from Commons coordinates; looking NE up the lower flights.* |||||| 
| `escaliers-2` | [La Cath%C3%A9drale de Lausanne et les Escaliers du March%C3%A9.jpg](https://commons.wikimedia.org/wiki/File:La_Cath%C3%A9drale_de_Lausanne_et_les_Escaliers_du_March%C3%A9.jpg) | Pkoppenb · CC BY-SA 3.0 | 2011-06-25 · early summer (25 Jun 2011) · around midday, clear | 80° | `[14, 512.3, -903, 60, 535, -925]` | low |
|  | ↳ *Upper flights: open cobbled steps on the left, covered stair on the right with a mossy concrete retaining wall and lush trees above; cathedral belfry on the skyline. Good for vegetation density and wall weathering. Placed at the top landing of the lower flights looking ENE towards the belfry; no camera coordinates on Commons.* |||||| 
| `escaliers-3` | [Escaliers du March%C3%A9 et rue Pierre-Viret (2).jpg](https://commons.wikimedia.org/wiki/File:Escaliers_du_March%C3%A9_et_rue_Pierre-Viret_(2).jpg) | Gzzz · CC BY-SA 4.0 | 2020-07-13 14:05 · summer (13 Jul 2020) · early afternoon, 14:05, clear | 75° | `[32.5, 513.5, -886.6, 8, 507, -902]` | medium |
|  | ↳ *Seen from Rue Pierre-Viret: the covered stair roof (tile, timber posts), stone house behind, street tree and asphalt. Good for roof tile colour and the timber structure from outside. Camera position from Commons coordinates; looking WSW down onto the covered flight.* |||||| 

#### Cathedral south side + terrace

| view | photo (Commons) | author · licence | date · season · light | hFOV | cam [x,y,z,tx,ty,tz] | conf. |
|---|---|---|---|---|---|---|
| `cathedral-south-1` | [Cath%C3%A9drale de Lausanne, southern side.jpg](https://commons.wikimedia.org/wiki/File:Cath%C3%A9drale_de_Lausanne,_southern_side.jpg) | Hendrik Heiser · CC BY-SA 4.0 | 2018-09-23 · early autumn (23 Sep 2018) · late afternoon / golden hour, low sun from the west | 100° | `[120, 524.9, -892, 112, 536, -914]` | medium |
|  | ↳ *Closest match to the art-direction light: warm low sun on the molasse of the south transept (rose window), the south porch (Portail des Apôtres) and the west belfry. Compare molasse hue in warm light, roof tile red, sky gradient. Ultra-wide; camera south-west of the transept, porch at image centre.* |||||| 
| `cathedral-south-2` | [Duomo di losanna, ext.,fianco 01.JPG](https://commons.wikimedia.org/wiki/File:Duomo_di_losanna,_ext.,fianco_01.JPG) | Sailko · CC BY 3.0 | 2014-05-21 10:22 · late spring (21 May 2014) · morning, 10:22, thin cloud | 90° | `[162, 525.7, -903, 95, 540, -925]` | low |
|  | ↳ *Whole south flank along the nave: buttresses, lancet windows, red tile roofs, crossing lantern spire. Weathered molasse with green-grey tint and dark staining. Looking west along the south flank from the east end; the direction is inferred, not from coordinates.* |||||| 
| `cathedral-south-3` | [Losanna, veduta dalla terrazza della cattedrale 02.JPG](https://commons.wikimedia.org/wiki/File:Losanna,_veduta_dalla_terrazza_della_cattedrale_02.JPG) | Sailko · CC BY 3.0 | 2014-05-21 10:21 · late spring (21 May 2014) · morning, 10:21, hazy | 75° | `[55, 527.5, -905, -300, 485, -880]` | low |
|  | ↳ *View from the cathedral terrace over the old-town roofs to the lake: terracotta/brown tile roofs, dormers, chimneys, street trees, the upper Escaliers du Marché roof (bottom right), lake haze and Tour Bel-Air. Main reference for roofscape and aerial perspective. Elevated on the terrace looking west over Place de la Palud towards Bel-Air.* |||||| 

#### Lausanne from the lake

| view | photo (Commons) | author · licence | date · season · light | hFOV | cam [x,y,z,tx,ty,tz] | conf. |
|---|---|---|---|---|---|---|
| `from-lake-1` | [Lausanne vue du Léman.jpg](https://commons.wikimedia.org/wiki/File%3ALausanne_vue_du_L%C3%A9man.jpg) | Gzzz · CC BY-SA 4.0 | 2016-12-28 15:04 · winter (late Dec), deciduous trees bare · mid-afternoon (15:04), low winter sun | 50° | `[-1030.9, 376.0, 2611.5, -200.0, 470.0, -600.0]` | medium |
|  | ↳ *Wide view of the whole city slope from ~2 km out on the lake (camera coordinate from Commons, outside the core area). Compare building density/colours, Sauvabelin ridge, haze, lake colour. Winter: ignore foliage.* |||||| 
| `from-lake-2` | [Lausanne et le CHUV.jpg](https://commons.wikimedia.org/wiki/File%3ALausanne_et_le_CHUV.jpg) | Gzzz · CC BY-SA 4.0 | 2019-09-15 11:04 · early autumn (Sept) · late morning (11:04), clear | 15° | `[-923.7, 376.0, 945.0, 450.0, 530.0, -1000.0]` | low |
|  | ↳ *Telephoto from a CGN boat W of Ouchy toward the centre and CHUV tower block (chimney left). Compare façade colour mix, roof colours, tree cover between buildings. Narrow FOV: use the game camera's centre crop.* |||||| 
| `from-lake-3` | [Ouchy et ses hôtels.jpg](https://commons.wikimedia.org/wiki/File%3AOuchy_et_ses_h%C3%B4tels.jpg) | Gzzz · CC BY-SA 4.0 | 2019-09-15 11:08 · early autumn (Sept) · late morning (11:08), clear | 40° | `[237.5, 376.0, 1182.0, -350.0, 385.0, 800.0]` | medium |
|  | ↳ *Ouchy shoreline from a boat SE of the port: château at left, hotels and trees along the quays, hills behind. Compare shoreline, quay walls, tree line, lake colour/reflections.* |||||| 
---

## Key URLs

- WMTS SWISSIMAGE (10 cm): `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/2056/28/{col}/{row}.jpeg` or `…/3857/{z≤20}/{x}/{y}.jpeg`. Capabilities: `https://wmts.geo.admin.ch/EPSG/2056/1.0.0/WMTSCapabilities.xml`
- STAC: `https://data.geo.admin.ch/api/stac/v0.9/collections/{ch.swisstopo.swisssurface3d-raster | ch.swisstopo.swisssurface3d | ch.swisstopo.swissimage-dop10 | ch.bafu.landesforstinventar-vegetationshoehenmodell}/items?bbox=6.612,46.503,6.646,46.531`
  - example DSM: `https://data.geo.admin.ch/ch.swisstopo.swisssurface3d-raster/swisssurface3d-raster_2025_2538-1151/swisssurface3d-raster_2025_2538-1151_0.5_2056_5728.tif`
  - example COPC: `https://data.geo.admin.ch/ch.swisstopo.swisssurface3d/swisssurface3d_2025_2538-1151/swisssurface3d_2025_2538-1151_2056_5728.copc.laz`
- 3D Tiles: `https://3d.geo.admin.ch/{ch.swisstopo.vegetation.3d|ch.swisstopo.swissbuildings3d.3d}/v1/tileset.json`
- Terms: https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices · https://www.geo.admin.ch/en/general-terms-of-use-fsdi · https://www.geo.admin.ch/en/change-limits-fair-use
- Panoramax: `https://api.panoramax.xyz/api/search?bbox=…` (CC BY-SA 4.0)
- Mapillary: https://www.mapillary.com/developer/api-documentation (token required; CC BY-SA 4.0)
- Poly Haven HDRI "Ouchy Pier" (CC0, Alexander Scholten, 2022-12): https://polyhaven.com/a/ouchy_pier
- Google Photorealistic 3D Tiles policies: https://developers.google.com/maps/documentation/tile/policies
- Ville de Lausanne geodata terms: https://www.lausanne.ch/prestations/cadastre/geodonnees-acquisition-utilisation.html

## Attribution additions, if adopted

- Streamed or baked SWISSIMAGE and swissSURFACE3D: "© swisstopo", already covered.
- Panoramax-derived façade colours: "Street-level imagery © Panoramax contributors (CC BY-SA 4.0)". This is a conservative choice, since the colours are only derived statistics.
