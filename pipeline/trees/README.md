# Trees

```sh
sh pipeline/trees/fetch_dsm.sh               # swissSURFACE3D Raster 2025 -> data-raw/trees/dsm (hedges, walls)
sh pipeline/trees/fetch_cc0.sh               # CC0 leaf scans (ambientCG) and barks (Poly Haven)
.venv/bin/python pipeline/trees/textures.py  # leaf atlas -> public/data/materials/trees-foliage
.venv/bin/python pipeline/trees/barks.py     # six barks -> public/data/materials/trees-bark
.venv/bin/python pipeline/trees/extract.py   # OSM species hints -> data-raw/trees/local.json
node pipeline/trees/build.mjs                # measured.json.gz -> public/data/trees/trees.bin.gz
node pipeline/trees/bushes.mjs               # bushes.json.gz -> public/data/grass/bushes.bin.gz (after trees and grass)
node pipeline/trees/pits.mjs                 # the openings in the paving round the trunks -> public/data/trees/pits.bin.gz (last: after props, docks and guards.mjs)
node --test test/trees.test.js test/pits.test.js
```

## Measured in the laser points (w19)

`measured.json.gz` (trees), `bushes.json.gz` (low growth) and `cells.json` (cover per 100 m, for `test/greens.test.js`) are committed. Measuring anew, about 3 min:

```sh
export GREENS_RAW=<empty folder>; sh pipeline/trees/fetch_laser.sh $GREENS_RAW/laz        # 1.6 GB
<python with laspy> pipeline/trees/rasters.py points && .venv/bin/python pipeline/trees/rasters.py
node pipeline/trees/drawn.mjs drawn.json; .venv/bin/python pipeline/trees/measure.py; .venv/bin/python pipeline/trees/measure_bushes.py drawn.json
.venv/bin/python pipeline/trees/tops.py; .venv/bin/python pipeline/trees/upper.py      # trees on gardens over garages; shrubs that lean out over the foot of a terrace wall
.venv/bin/python pipeline/trees/audit.py drawn.json      # laser against game: shares by zone, the 40 worst places
```

- The survey flew on 4 and 5 April 2025, before the leaves. Its own class for green points replaces the colour test. A crown the laser could not see through is evergreen
  (`dense` > 0.8: spruce, cedar, pine, cypress by shape). The bare crowns let it see the bushes under them.
- A trunk whose crown hangs over a way goes to the nearest free spot under that crown. Trees in car parks stay. Crowns hang over retaining walls.
- Bushes: dense points from 0.4 to 3 m, filled with bodies (long and narrow = clipped). `bushes.mjs` moves them (up to 1.5 m) or makes them narrower until they stand clear of ways, rounded
  corners, pavements (`streets.mjs`), houses, walls (at most 0.15 m over their line), tracks, asphalt, paving and gardens drawn by hand; more than half on hard ground with no way out: left out.
  The same file lists the places where no shrub of a bed grows (`parseBare`): a street, a pavement or a square is drawn over the bed there. Drawn by the grass layer (`src/world/grass`): with leaves up to 42 m, as a light body with a few big leaf cards up to 190 m.
- Colours come from the photo of 2023; a tree planted since takes the mean colour. Copper beeches are red.

Needs the data-raw swissalti3d and swissimage caches. Re-run `build.mjs` when roads, buildings or docks change.

- Positions, heights and crown radii are measured (laser); species come from OSM tags, else from density,
  shape and place (plane trees on the quays and Avenue d'Ouchy).
- Trunks keep half-width + 0.8 m from every way and stay out of dock clear zones (nudged, else dropped).
- Source: © swisstopo swissSURFACE3D Raster, swissALTI3D, SWISSIMAGE (add to the credits panel).

Cost check: `node reports/trees/measure.mjs` (dev server on 5211).

Colliders carry `top`, `crownBase` (m a.s.l.) and `crownR` (m). Ground heights are read from the live heightfield.

Also removed: trunks within 3 m of open metro/tram track, 3.3 m of rail axes, on platforms, or at stop shelters,
stop poles and traffic lights (`exclusions.mjs`). Re-run `build.mjs` when metro, rail or props data change.

Mapped trees too small for the canopy model, and the replanted Esplanade du Flon, use the YOUNG form (small, open crown).
`planted.json` lists young trees that no source has yet, found on a photo and placed by hand (`why`, `x`, `z`): `build.mjs` plants them in the same form.
Chance (the kind of a broadleaved tree nobody mapped, the shape of every tree) hangs on the place of the tree: one put in or taken out by hand leaves all the others as they are.
All Overture building polygons are masked out of the canopy model (green and copper roofs read as trees).

Trunks also keep 0.6 m of air to roof edges, awnings and street lamps, stay out of fountain basins and off the forecourt of
the cathedral's belfry (moved up to 4 m, else dropped). Low trees at the very edge of a way are dropped: they read as bushes on it.

Bark: one 512 px RGBA8 array layer per bark (brightness, hue mix, normal x, y); tints and tile sizes in `src/world/trees/bark.js`.
Wood vertices carry `leaf = -(layer + tube radius)` and `color.gb` = bark coordinates; the shader turns them into metres.

w19: a trunk may stand within 4 m of a drop when a retaining wall lies between them (it holds the ground, and the trunk keeps 1.5 m off it), and a tree measured on a
strip between two roads stays there. A trunk moved up over a wall keeps its top where it was measured. 381 trees more over the whole map.

w19, plants on the street: `bushes.mjs` weighs every bush against what the roads layer really draws (`data-raw/grass/paved.bin`: streets, pavements, paths, squares), its middle line never on it
and at most a fifth of its outline. `bare.bin.gz` (`bare.py`, from the laser) says where beds and hedges of the map run on over bare ground (walls, ballast, slabs, lawn): no shrub and no hedge
there (`bushes.mjs`, `../grass/build_mask.py`). Trees keep their measured places, also on a pavement. Order: `../grass/paved.mjs`, `../grass/build_mask.py`, `build.mjs`, `bushes.mjs`.
A bush's foot stands on soft ground: at most a tenth of its outline on hard ground, never its middle, and its outermost leaves (0.3 m past the outline) not in a house front. It moves or gets narrower first.

w19, tree pits (`pits.mjs`, drawn by `src/world/trees/pits.js`): 5,093 of the 5,340 trunks on drawn asphalt, slabs or setts stand in a pit of 0.6 to 2 m, turned with the kerb (else the way or
the house front), clear of kerb, carriageway, paint, houses, walls, stairs, doors, docks, posts and covers; without room it gets smaller, under 0.6 m there is none. One street has one size, filling
and edging: earth or fine gravel between granite setts or flat steel; on slabs and setts an iron grate. Guessed: which street has which (drawn by lot from its name), and the sizes. Free photos of
Lausanne show no pit close enough to measure. The file belongs to one `trees.bin.gz` (it carries a mark of their places): after `build.mjs` run `pits.mjs`, or no pit is drawn.
Before that, 3,500 trees had round grates or pits, also in soft ground; the streets are pulled towards the eye and covered many of them, wholly or in part.

w19, stems (`stems.mjs`): no stem goes through the slab of a bridge, a wall, a fence or a railing. `build.mjs` puts it beside (43 moved, at most 1.6 m), else it goes; `../props/guards.mjs` keeps its railings
off the trunks. 26 trunks stand on the asphalt of a rounded street corner (`pits.mjs --lanes` lists them): the photo shows only their crowns and the laser no stem, so they were not moved and have no pit.
