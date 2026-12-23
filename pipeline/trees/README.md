# Trees

```sh
sh pipeline/trees/fetch_dsm.sh               # swissSURFACE3D Raster 2025 -> data-raw/trees/dsm
sh pipeline/trees/fetch_cc0.sh               # CC0 leaf scans (ambientCG) and barks (Poly Haven)
.venv/bin/python pipeline/trees/textures.py  # leaf atlas -> public/data/materials/trees-foliage
.venv/bin/python pipeline/trees/barks.py     # six barks -> public/data/materials/trees-bark
.venv/bin/python pipeline/trees/extract.py   # OSM species hints -> data-raw/trees/local.json
.venv/bin/python pipeline/trees/lidar.py     # DSM - swissALTI3D, checked on SWISSIMAGE -> lidar.json + reports/trees/lidar_*.png
.venv/bin/python pipeline/trees/green.py     # lawn seen in the orthophoto -> green.bin
node pipeline/trees/build.mjs                # -> public/data/trees/trees.bin.gz
node --test test/trees.test.js
```

Needs the data-raw swissalti3d and swissimage caches. Re-run `build.mjs` when roads, buildings or docks change.

- Positions, heights and crown radii are measured (LiDAR); species come from OSM tags, else orthophoto
  colour/shape and place (plane trees on the quays and Avenue d'Ouchy).
- Trunks keep half-width + 0.8 m from every way and stay out of dock clear zones (nudged, else dropped).
- Source: © swisstopo swissSURFACE3D Raster, swissALTI3D, SWISSIMAGE (add to the credits panel).

Cost check: `node reports/trees/measure.mjs` (dev server on 5211).

Colliders carry `top`, `crownBase` (m a.s.l.) and `crownR` (m). Ground heights are read from the live heightfield.

Also removed: trunks within 3 m of open metro/tram track, 3.3 m of rail axes, on platforms, or at stop shelters,
stop poles and traffic lights (`exclusions.mjs`). Re-run `build.mjs` when metro, rail or props data change.

Mapped trees too small for the canopy model, and the replanted Esplanade du Flon, use the YOUNG form (small, open crown).
All Overture building polygons are masked out of the canopy model (green and copper roofs read as trees).

Trunks also keep 0.6 m of air to roof edges, awnings and street lamps, stay out of fountain basins and off the forecourt of
the cathedral's belfry (moved up to 4 m, else dropped). Low trees at the very edge of a way are dropped: they read as bushes on it.

Bark: one 512 px RGBA8 array layer per bark (brightness, hue mix, normal x, y); tints and tile sizes in `src/world/trees/bark.js`.
Wood vertices carry `leaf = -(layer + tube radius)` and `color.gb` = bark coordinates; the shader turns them into metres.
