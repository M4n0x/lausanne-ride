# Ground cover: lawns, beds, gravel, earth, asphalt and paving off the streets

What covers the ground, as clean outlines. `cover.bin.gz` (measured, committed) is the result; the game paints it round the camera
(`src/world/terrain/cover.js`), the ground shader and the blades of grass read that picture.
The colours were measured in the sun (`relight.py`). Of the photo itself the shader keeps only what is lighter or darker over a few metres in the sun (on lawns also small
worn spots): where the photo lies in the shade of its own hour, or shows a parked car, the piece has its plain colour. Bare places of the picture are grey-brown, not black.

```sh
node pipeline/cover/install.mjs      # every rebuild: cover.bin.gz -> public/data/terrain/, data-raw/grass/cover.bin (before the grass step)
```

Measuring anew (needs the laser points sorted by cell and the 10 cm photos, about 3 min in all; `COVER_SRC` = their folder, `COVER_WORK` = an empty one):

```sh
.venv/bin/python pipeline/cover/features.py      # photo and laser on one 0.25 m grid (parts side by side: features.py 0 3, 1 3, 2 3)
node pipeline/cover/surfaces.mjs $COVER_WORK     # what the roads layer draws
.venv/bin/python pipeline/cover/known.py         # streets, squares, houses, tracks, water, areas of the map, height over the ground
.venv/bin/python pipeline/cover/train.py         # only when the inputs change: weights.json
.venv/bin/python pipeline/cover/label.py         # the class of every cell, then no scraps
.venv/bin/python pipeline/cover/trace.py         # outlines -> cover.bin.gz, lawns.json (lawns in paved squares: build_roads.py cuts them out)
```

How a cell gets its class (`label.py`):

- A small model learned from the surfaces the map names: colour and grain of the photo, brightness and roughness of the laser's ground points.
- Green is alive: neither asphalt nor gravel. In deep shade and under crowns the photo says little. There the laser counts, one-sided: a crown only
  takes light away, so bright ground is lawn, and rough ground is no asphalt. What is still unsure follows the open ground 4 m round it.
- The mapped areas (grass, park, playground, parking ...) shift the balance, they decide nothing alone.
- The green of a crown is no lawn. On a square, and within 8 m of a pedestrian street, its paving runs on under the trees. Elsewhere the ways
  under the same crowns are the yardstick: ground as dim and as even as they are is paving or gravel, brighter ground is lawn.
- A crown with lawn round it stands on that lawn; closed crowns have earth and leaves under them. In a park the ground under them is lawn. Knee to chest high green is a planted bed.
- Strips under 1.25 m between green and asphalt are mixed pixels of the photo and go; so do pieces under a few square metres (`MIN_AREA`).
- Every class goes on for 1.25 m under streets and houses: no gap when a kerb stands a little further back.

`gardens.json` holds gardens and beds measured by hand (paths, beds in rows, hedges): `garden.py` turns them into beds, low box hedges and roses.

`tops.json` (made by `tops.py`) holds what lies on gardens and car parks over garages: the measuring took them for houses. `drawn.mjs` puts it on top like the next one.

`paths.mjs`: a paved path from every house door on soft ground to the next paved ground: straight on up to 8 m, else the shortest way round within
25 m in at most four pieces, 1.5 m wide (1 m in narrow places), never through houses, walls, trunks or hedges (as the last run left them) or up a
bank. `install.mjs` lays them; `install.mjs --base` writes only `cover_base.bin`, the ground without them, which `buildings/build.py` reads first.

`drives.json`: asphalt under crowns that the model took for lawn. Of 81 streets and drives that end at green ground with asphalt beyond, the laser has level, even ground as dim
as the street right across the gap at one only (Chemin de la Source, 8 m; checked on the photo): one of its kind, so drawn by hand and not a rule.

`quai.json`: the Quai de Belgique round the monument "La Belgique reconnaissante" (report 86): its round lawn on the paving, two flower beds with shrubs; same fields as `cite.json`.

`rhodanie.json`: the two clipped hedges along the Chemin des Pêcheurs, beside the park and ride of Ouchy and the gravel works (report 110); hedges only.

`savoy.json`: the drive of the Hôtel Royal Savoy in its own warm grey, from the kerb of the street to the house, its flush stone lines, the paving before the lift, two clipped hedges and a few shrubs (report 113); same fields as `cite.json`.

`madeleine.json`: the Place de la Madeleine (report 127): gravel, asphalt round the large lawn, the two lawns with their stone edge, the planted bank under the pines, the soft grounds of the playgrounds, clipped hedges and shrubs. `NO_FILL` in `pipeline/roads/build_roads.py` keeps the paving from wall to wall out of it. The walls are `madeleine-*` in `pipeline/walls` (`yards.json`, `corners.py`), the stair is 164244499 in `pipeline/stairs/by_hand.json`.

`chateau.json`: the grass beds beside the great stair of the Place du Château and the way over its landing (report 130); the stair is 45269833 in `by_hand.json`, the walls are `chateau-cour`, `chateau-cour-s` and `chateau-davel`.

`olympic.json`: the park of the Olympic Museum (report 122): forecourt, landings of the steps, the places of the statues beside the long stairs, the terrace of the canal, the lawns
between them; same fields as `cite.json`. Slabs, pools and columns on it: `src/world/hero-lakeside/olympic-court.js`.

`roundabouts.json`: lawns, beds and gravel on the islands of the roundabouts, with their flowers (`shrubs`, kinds 4 to 6 of `garden.py`). The outlines of the islands themselves: `pipeline/roads/roundabouts.json`.

`cite.json`: the garden of the Vieux-Lausanne below the cathedral (bar Les Jardins, report 83): gravel, four beds with box edging, shrubs; same fields as
`theatre.json` (a fifth value of a shrub: its kind, 1 = in flower). Its pool, hut and tables are in `pipeline/signs/venues.json`.

`painted.json`: ground painted in a colour of its own (the terrace with the round seats beside the stairs to the Place de l'Europe).

`riponne.json`: the Place de la Riponne since summer 2025: the painting "Affleurer" (bands and circles), gravel, the garden behind the paling. Traced on street photos of 30 January 2026 laid flat; `guess: 1` marks what no photo shows. The first piece paves over the lawns and hedges of 2023; `pipeline/roads/build_roads.py` lays the slabs there and `src/world/roads/index.js` paints them from the cover picture.

`railBeds` in `install.mjs` lays gravel in the tone of the ballast under the tracks of the railway (2.7 m to both sides of an axis), below all that is drawn by hand.

`theatre.json` holds the gardens along the Avenue du Théâtre, drawn by hand on the photo: outlines (`drawn.mjs` cuts them at the 125 m squares and puts
them on top of the measured ones, the last piece on a spot wins), bushes (x, z, height, width) and clipped hedges (`garden.py`). The heights of the
bushes on the two banks under the trees are estimated from street photos: no survey sees them. The square they lie on (`GARDENS` in
`pipeline/roads/parks_theatre.py`) is no longer drawn as slabs.
