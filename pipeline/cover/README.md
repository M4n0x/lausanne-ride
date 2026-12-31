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

`lakefront.json` (w22): the lawn between the two paths of the Quai de Belgique and the Quai d'Ouchy where the map had asphalt under its trees (the ground points of the laser there are as bright as on the open lawn;
under the densest crowns far dimmer than paving: earth), and nine clipped hedges along the Avenue Général-Guisan (line, height, width by the laser; up to 1 m further back where the drawn pavement is wider).

`rhodanie.json`: the two clipped hedges along the Chemin des Pêcheurs, beside the park and ride of Ouchy and the gravel works (report 110); hedges only.

`savoy.json`: the drive of the Hôtel Royal Savoy in its own warm grey, from the kerb of the street to the house, its flush stone lines, the paving before the lift, two clipped hedges and a few shrubs (report 113); same fields as `cite.json`.

`madeleine.json`: the Place de la Madeleine (report 127): gravel, asphalt round the large lawn, the two lawns with their stone edge, the planted bank under the pines, the soft grounds of the playgrounds, clipped hedges and shrubs. `NO_FILL` in `pipeline/roads/build_roads.py` keeps the paving from wall to wall out of it. The walls are `madeleine-*` in `pipeline/walls` (`yards.json`, `corners.py`), the stair is 164244499 in `pipeline/stairs/by_hand.json`.

`chateau.json`: the grass beds beside the great stair of the Place du Château and the way over its landing (report 130); the stair is 45269833 in `by_hand.json`, the walls are `chateau-cour`, `chateau-cour-s` and `chateau-davel`.

`olympic.json`: the park of the Olympic Museum (report 122): forecourt, landings of the steps, the places of the statues beside the long stairs, the terrace of the canal, the lawns
between them; same fields as `cite.json`. Slabs, pools and columns on it: `src/world/hero-lakeside/olympic-court.js`.

`roundabouts.json`: lawns, beds and gravel on the islands of the roundabouts, with their flowers (`shrubs`, kinds 4 to 6 of `garden.py`). The outlines of the islands themselves: `pipeline/roads/roundabouts.json`.

`cite.json`: the garden of the Vieux-Lausanne below the cathedral (bar Les Jardins, report 83): gravel, four beds with box edging, shrubs; same fields as
`theatre.json` (a fifth value of a shrub: its kind, 1 = in flower). Its pool, hut and tables are in `pipeline/signs/venues.json`.

`vallon.json`: the Place du Vallon: planted islands and beds, pale concrete round them, traced on the photo of 2023; under two crowns the outline is a guess. `build_roads.py` cuts all its pieces out of the asphalt of the square; the kerbs of the islands are `isles` in `pipeline/roads/roundabouts.json`.
`bergier.json`: the Place Liliane-Bergier: treads of its long steps, strips of earth, pale slabs, the kerb stone along the pavement (photo of 2023, laser); the stones of the steps are `seatWall` in `pipeline/props/places.json`.
`tunnel.json`: the Place du Tunnel since June 2024: gravel, wood chips, the soil and shrubs of its planters (laser of 2025; the pattern of the north islet off a photo of 2024). `build_roads.py` cuts its `loose` and `bed` pieces
out of the asphalt; the timber round them is `src/world/props/tunnel.js`.

`montbenon.json`: the Esplanade de Montbenon round the water mirror (report 157) and, w29, the garden before the casino: two lawns, beds and their kerbs of pale stone, the place of broken slabs round the fountain (the ground
shader lays what is paving in the box `BROKEN_SLABS` of `src/world/terrain/cover.js` like that), gravel up to the hedge. Aerial photo of 2023; the beds are the same outlines as in `src/world/props/casino-garden.js`.

`tribunal.json`: the Avenue du Tribunal-Federal (report 148): the strips of lawn beside the path, nine places with two benches (set by `pipeline/props/build.py`) and a round shrub, the clipped hedges
behind the north pavement, the two paved courts and the landing of pale setts before the Tribunal federal. Lines off the photo of 2023, hedges and shrubs by the laser of 2025.

`navigation.json`: the playground on the Place de la Navigation: blue soft floor with its row of setts, wood chips round the climbing frame.

`greens.json`: green the measuring called asphalt or paving (w20t): the quay at Ouchy (oval lawn round the tree with its kerb, the strip of setts between the two lawns), the lawn beside the long roof of the
station, gardens, and the soil under fifteen clipped hedges: `bushes.mjs` drops a hedge whose middle stands on asphalt, so each of them was missing. Traced on the photo of 2023, the hedges
also by the laser of 2025; `guess: 1`: part of the outline lies under a crown. Its hedges by hand are those the masks of houses and ways hide from
`measure_bushes.py`, whole or in part: along a terrace, between two car parks, beside a street, along a drive and in two car parks. Test: `test/hedges-stand.test.js`.

`palmiers.json`: the courts, garden and yards of the hotel at the Rue du Petit-Chêne, which lie deep between its walls (w20, report 153).
`floors` in `install.mjs` takes the blue out of measured pieces (418) and the red out of three (a crane, a container, a car): blue in the photo is the sky's light in the shade, a roof or a parked car, never the ground. They keep their brightness.
Pools and courts are drawn by hand and come on top.

`painted.json`: ground painted in a colour of its own (the terrace with the round seats beside the stairs to the Place de l'Europe).

`riponne.json`: the Place de la Riponne since summer 2025: the painting "Affleurer" (bands and circles), gravel, the garden behind the paling. Traced on street photos of 30 January 2026 laid flat; `guess: 1` marks what no photo shows. The first piece paves over the lawns and hedges of 2023; `pipeline/roads/build_roads.py` lays the slabs there and `src/world/roads/index.js` paints them from the cover picture.

`gare.json` (w30): asphalt under the roofs of the station and at the foot of its buildings, where the photo shows shade.
`museum-square.json` (w30): the square of the museums west of the station (Plateforme 10): one light asphalt instead of the patchwork of the building years, fields of concrete with old rails, the strip of gravel
before the art museum with its paved ways to the doors, bark round the trees, the light terraces. Aerial photos of 2020 and 2023, photos of 2019 to 2026. The lines in it: `pipeline/roads/museum_square.json`; slabs to sit on,
lamps and the green engine: `src/world/props/museum-square.js`.
`ruchonnet.json` (w30): the avenue over its arches: pavement, lawn and low shrubs between the wall and the street, pale concrete before the garage doors.

`railBeds` in `install.mjs` lays gravel in the tone of the ballast under the tracks of the railway (2.7 m to both sides of an axis), below all that is drawn by hand.
`growth` lays soil under every bush and hedge of the laser that stands in the open on what the photo calls asphalt or paving (w20: 3,400 places, most of them in the shadow of a house). It lies lowest of all.

`theatre.json` holds the gardens along the Avenue du Théâtre, drawn by hand on the photo: outlines (`drawn.mjs` cuts them at the 125 m squares and puts
them on top of the measured ones, the last piece on a spot wins), bushes (x, z, height, width) and clipped hedges (`garden.py`). The heights of the
bushes on the two banks under the trees are estimated from street photos: no survey sees them. The square they lie on (`GARDENS` in
`pipeline/roads/parks_theatre.py`) is no longer drawn as slabs.
