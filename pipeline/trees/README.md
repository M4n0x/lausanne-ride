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

The layout of `trees.bin.gz` is known in two places only: `src/world/trees/format.js`, and `trees_file.py` for the Python steps (the test asks for it).

## Measured in the laser points (w19)

`measured.json.gz` (trees), `bushes.json.gz` (low growth) and `cells.json` (cover per 100 m, for `test/greens.test.js`) are committed. Measuring anew, about 3 min:

```sh
export GREENS_RAW=<empty folder>; sh pipeline/trees/fetch_laser.sh $GREENS_RAW/laz        # 1.6 GB
<python with laspy> pipeline/trees/rasters.py points && .venv/bin/python pipeline/trees/rasters.py
node pipeline/trees/drawn.mjs drawn.json; .venv/bin/python pipeline/trees/measure.py; .venv/bin/python pipeline/trees/measure_bushes.py drawn.json
.venv/bin/python pipeline/trees/tops.py; .venv/bin/python pipeline/trees/upper.py      # trees on gardens over garages; shrubs that lean out over the foot of a terrace wall
.venv/bin/python pipeline/trees/crowns.py                                               # the lowest boughs and the real width of every crown (last: it adds two numbers per tree)
.venv/bin/python pipeline/trees/audit.py drawn.json      # laser against game: shares by zone, the 40 worst places
```

- The survey flew on 4 and 5 April 2025, before the leaves. Its own class for green points replaces the colour test. A crown the laser could not see through is evergreen
  (`dense` > 0.8: spruce, cedar, pine, cypress by shape; a cypress broader than 0.45 of its height becomes a yew). The bare crowns let it see the bushes under them.
- A trunk whose crown hangs over a way goes to the nearest free spot under that crown. Trees in car parks stay. Crowns hang over retaining walls.
- (w20) `bushes.json.gz` = `[x, z, angle, length, width, height, clipped, open]`. In the dark (house or tree shadow on the photo) the laser's word holds: it called 0.55 % of the 4,468 parking bays
  growth. Clipped also: up to 3.5 m wide with a top like a table. A second pass takes strips under 1.4 m wide (`strips` in `audit.py`): 0.7 to 4.2 m high, a metre from every crown, 3 m and
  longer. `open` = no crown over it: `../cover/install.mjs` lays soil under those on "asphalt", and `build.mjs` plants no small tree in a clipped one. `cells.json` counts the strips too.
- (w30) On ground laid out by hand (`byHand`: theatre, garden below the cathedral, Grandes-Roches, square of the museums) the bushes of the laser are left out: it took the planted slabs and what stood on the square for bushes.
- `WHY=out.json node pipeline/trees/bushes.mjs` writes what was left out, with the reason; `drawn.mjs` gives the shrubs of the beds as the game sets them.
- Bushes: dense points from 0.4 to 3 m, filled with bodies (long and narrow = clipped). `bushes.mjs` moves them (up to 1.5 m) or makes them narrower until they stand clear of ways, rounded
  corners, pavements (`streets.mjs`), houses, walls (at most 0.15 m over their line), tracks, asphalt, paving and gardens drawn by hand; more than half on hard ground with no way out: left out.
  The same file lists the places where no shrub of a bed grows (`parseBare`): a street, a pavement or a square is drawn over the bed there. Drawn by the grass layer (`src/world/grass`): with leaves up to 42 m, as a light body with a few big leaf cards up to 190 m.
- Colours come from the photo of 2023; a tree planted since takes the mean colour. Copper beeches are red.

Needs the data-raw swissalti3d and swissimage caches. Re-run `build.mjs` when roads, buildings or docks change.

- Positions, heights and crown radii are measured (laser); species come from OSM tags, else from density,
  shape and place (plane trees on the quays west of x = -345 and on the Avenue d'Ouchy; the Quai de Belgique and the Quai d'Ouchy further down).
- Trunks keep half-width + 0.8 m from every way and stay out of dock clear zones (nudged, else dropped).
- Source: © swisstopo swissSURFACE3D Raster, swissALTI3D, SWISSIMAGE (add to the credits panel).

Cost check: `node reports/trees/measure.mjs` (dev server on 5211).

Colliders carry `top`, `crownBase` (m a.s.l.) and `crownR` (m). Ground heights are read from the live heightfield.

Also removed: trunks within 3 m of open metro/tram track, 3.3 m of rail axes, on platforms, or at stop shelters,
stop poles and traffic lights (`exclusions.mjs`). Re-run `build.mjs` when metro, rail or props data change.

Mapped trees too small for the canopy model, and the replanted Esplanade du Flon, use the YOUNG form (small, open crown).
`planted.json` lists young trees that no source has yet, found on a photo and placed by hand (`why`, `x`, `z`): `build.mjs` plants them in the same form.
With `h` and `r` (m, as the laser measures them) one is as high and wide as that, `genus` gives it its kind (as in OSM), `rgb` its colour on the aerial photo; where a crown was measured within 4.5 m it is taken for that tree and left out, unless the row says `beside`.
A row with `row` (list of [x, z]) and `genus` tells the kind of mapped trees that photographs show and the map does not (w36: the fourteen young trees on the museums' square came out as four kinds).
Its rows with `gone` (m) take out what is no tree, a crown of the survey as well as a tree of the map. A tree set by hand is there even in the asphalt of a square (`test/trees.test.js`). 56 of them are ivy on high walls (w20): the canopy model has a crown there and no trunk. Found as trees within 3 m of a wall of over 4 m whose top they do not
reach, with 90 % of the laser's foliage within 2 m of that wall; all 60 that came out were looked at on the aerial photo of 2023, four are trees and stay.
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

w22, the rows of the Quai de Belgique and the Quai d'Ouchy (x > -345): they were plane trees with a flat crown on a bare pole. Photos of September 2023 show full, egg-shaped crowns on thin dark stems; the laser of
2025 has the lowest twigs of half of them 3.9 m up, over the street too. So `build.mjs` gave the rows limes (the species is a guess) and let their boughs hang as low as 3.9 m over the street
(4.6 m elsewhere; since w23 every tree has its own value, see below); the trees on the lawns behind them get the mix of the other streets. The southern row stands in long islands of grass
with a granite edge (`ISLAND` in `pits.mjs`: 1.7 x 6.2 m, 62 trees; shorter where something is in the way), 1.6 m behind the kerb: so wide is the cycle path. Size and place come from the photos laid flat; the laser of 2025 is brighter there too.

w23, crowns as they are (`crowns.py`, "Headroom" in `build.mjs`, `raised` in `src/world/trees/format.js`). Until then a rule raised 9,826 crowns over streets and paths by four fixed steps, and
2,626 of them ended as flat discs on bare poles (less deep than half their width). The laser has 37 such crowns over all lanes: its lowest boughs hang 3 m up over lanes and 2.5 m over paths (middle
values; four in five between 0.5 and 5.5 m). `crowns.py` measures them for 31,570 trees in layers of half a metre. Now every tree within 12 m of a way or on paved ground has its own height of the
lowest leaf (`low`, 1/100 of its height; 0 = as the model has it), and one model per kind is raised or let down in the vertex shader: near, middle and far trees, their shadows, the colliders and the
opening flight use the same value. Under 1.5 m the laser cannot tell boughs from a hedge below them: those trees keep the shape of the model. Only leaves that would hang over a lane under 3.6 m or over
a path under 2.75 m go higher, counted leaf by leaf (`skirts`: how low each model hangs how far out). Before a crown gets flat it gets narrower. A crown that was measured as one with its neighbour
is as wide as the middle between its area and its narrow axis says (the narrow axis alone would lose 4 % of the city's crowns).
