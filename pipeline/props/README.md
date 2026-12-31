# Street furniture pipeline

    .venv/bin/python pipeline/props/build.py

Inputs: `data-raw/osm/osm.json`, `public/data/roads/roads.json`, `public/data/docks/docks.json`, `public/data/terrain/{meta.json,height.bin}`.
Output: `public/data/props/props.json` (decimetre integers, local frame; `stats` holds counts and skips).
Re-run whenever roads.json changes: walls/fences and posts are filtered against the road corridors.

Mapped walls and fences keep 0.55 m from a way's edge and 1.7 m from its middle where they cross it or stand at its end. A piece that runs along the way may
stand 0.1 m from the edge (1.05 m from the middle): the robot got stuck no more often, and 628 more pieces stay (w19, `in_the_way`).


A mapped line a little inside the way it runs along goes to the way's edge (`edge_shift`, w19: up to 1.2 m, and back over 0.3 m per metre), and where a gate or a path crosses only its
own width stays open (`halves`, down to 0.75 m). `wall_lines.json` (`wall_lines.py`, laser 2025) has the lines of mapped walls that stand 0.15 m or more off the map, and places (`no`) where
the ground runs right across: nothing is added there, but nothing is taken away either, as the photo shows a wall at most of them. m of wall and fence left out, by reason: `stats.m_…`.

Retaining walls are dropped (the walls layer draws them). A mapped wall that runs right along a house is the foot of its
front and is not drawn either (`on_front`, w19, closer than half a metre: 1.4 m of wall stood before the shop windows of the Rue de Bourg). Wall/fence ways are cut into <= 3 m
pieces; a piece within max(half width + 0.6, 1.7) m of any non-tunnel way, or 1.5 m of a dock, is dropped.
So is a piece that runs along the foot of a retaining wall, or behind one that has a parapet of its own (`is_retaining`, w15):
OSM maps those walls a metre off, and they stood there twice. Re-run when docks.json or walls.json.gz changes too.

**How high (`wall_heights.py`, `wall_heights.json`, w20y).** The map gives a height for 7 of 266 walls; the others stood 1.4 m high. Now every metre of them is measured on all laser points of 2025: the
ground of the higher side and the top, that is the highest level with many points in it. A third of the length has nothing standing over that ground: the edge of a terrace, a kerb round a lawn, a hedge,
a wall that was pulled down. There is no wall any more (`as_measured` in `build.py`); before, 1.7 km of them stood 1.4 m high on flush terraces, and 1,378 of 1,557 m that are there were more than 0.3 m off.
The height is taken over the ground as the game has it, so that the top is right; none inside a house (parapets of a roof terrace); over 2.4 m only 3 m long and more and clear of the
houses; where nobody could see it, as the piece beside it, else 1 m (half of the measured ones are 0.75 to 1.4 m). Glass is no wall of stone. Railings along the open edges come by rule (`guards.mjs`).
A line mapped on the low side of its step is moved up to the edge, within 1.2 m; beside a flight of stairs or the deck of a footbridge it is their parapet and those layers draw it. Pieces under 1.5 m join the
one beside them, and what then stands alone and shorter than that (4 m where nobody saw it) is left out: mostly the end of a longer wall that another layer has (`stats.walls_stumps`).
The two raw steps need the original tiles: `--lines` (the mapped lines), `--points` (laspy), then the heights; the result is in the repository.

`wall=noise_barrier` (`NOISE`, + 20 m in the file, `noise` in `format.js`): the noise barriers along the railway from the station towards Pully, 1.1 km, 2.5 to 3.3 m high (laser). Known from the
tender of 2013 and a court decision of 2017: concrete panels between steel posts, built in 2014/15, the one between the sidings of Paleyres and the line to Vevey 505 m long and 3 m high.
Guessed: a post every 5 m, panels 1 m high, their grey.

`clear.json`: [x, z] spots where the robot cyclist still got stuck on a prop; 2.5 m around each is kept empty. Also the way in of the Royal Savoy (no lamp, no stop in it).

    .venv/bin/python pipeline/props/textures.py   # CC0 ambientCG sets -> public/data/materials/props-*

build.py also reads `public/data/buildings/footprints.bin.gz` (lanterns, terraces): re-run after buildings change.
Street-name plates and wall lanterns go on footprint corners, but the game does not draw a wall at every corner (landmark
models, open ground floors). `node tools/wall-mounts.mjs <dev server url> --write` finds the ones hanging in the air and adds
their corners to `no_wall.json`; `build.py` then takes the next corner. Repeat until it reports none (w15: 68 -> 0).

    .venv/bin/python pipeline/props/fetch_city.py  # hydrants, stops, bollards... -> data-raw/props/city.json

Also reads roads/busstops.json, traffic/trolleybus_routes.json, traffic/wires.json (poles: run after build_wires.py) and
the last build of grass/hedges.bin.gz: no post stands in a hedge. A bus stop's totem stands level with its street (0.6 m),
and moves up to 25 m along it where the ground beside the stop is a bridge, a bank or a terrace. No wall of walls/walls.json.gz runs
between it and its street (`walled_off`), and nothing stands in one (`in_wall`; mapped lamps keep their place).

## Bus shelters (`shelters.json`, w27)

One row a shelter, 92 of them, each measured: the middle of its roof, the way its front looks, length, depth and level of the roof from the laser of April 2025, checked against the aerial photo.
Never by rule: a stop without a row has its totem only. The kinds (`city`, `pully`, `small`, `canopy`) are modelled after open street photos of 2018 to 2025; the head of the file says what each is.
`src/world/props/shelter-plan.js` holds their sizes once, for the models (`shelter-models.js`), the glass and the name strips, the colliders, the people, the docks and the traffic; props.json has a row of 10
numbers a shelter in cm (`SHELTER_ROW`). What the map has in the same place (bench, bin, ticket machine) gives way or moves out at the side; a stop with a shelter that bears its name has no totem beside it.
Known: place, size, kind. Guessed: the side of the ticket machine where the map has none (right, as on six photos), what hangs in the poster frames. Test: `test/shelters.test.js`.

## Parks and squares (w19)

    .venv/bin/python pipeline/props/parks.py <osm.json> <points folder>   # -> parks.json (measured; only when the map or the survey is new)

`parks.json`: chess boards, table-tennis and picnic tables, play equipment, sculptures, town maps, the long seats of the Quai des Savoyards:
kind, place, direction, size, and `by` what they were measured (laser 2025, photo 2023, or only the map). `build.py` reads it and keeps every solid
thing off streets, paths (0.35 m beyond the walked middle), walls, houses, trunks and docks: it moves it up to 2 m, else leaves it out (it prints
which). A bench, bin or bicycle stand in the same place gives way. Kinds, sizes, colliders: `src/world/props/parks.js`; models: `park-models.js`, the statues modelled after photos: `monuments.js`
(their size at scale 1 must stay the `s` of parks.js: `test/parks.test.js`). To correct one thing, edit the lists in `parks.py` and run it again.
Whether a slide or a swing stands somewhere was read off the photo; the model is a plain one of that kind, not a copy.

`places.json` (by hand, same fields): single pieces seen on a photo, such as the stone benches on the terrace of the Rue Pierre-Viret.
`petit-chene.json` (by hand): lamps of the Rue du Petit-Chêne read off the aerial photo, its bollards; all lamps along its `line` get style 4 (`lampBowl`).
`yardGate`, `yardWall`: the entrance of the school yard beside the Escaliers des Grandes-Roches (report 80). Laser 2025: a wall 0.85 m high from the
house, an opening of 2.3 m with one thin return 1.8 m up at its side, a pier 1.85 m high. That a gate hangs there and is shut is what the user remembers:
OpenStreetMap has neither a gate nor an access tag. `CLOSED_WAYS` (src/world/props/parks.js) keeps routes and people out of the yard.

`quay.json` (by hand, same fields): the harbour front of Ouchy, x -760 … -250, z 640 … 1000. Places from the laser survey of 2025 (post by post), bollards from the
photo from above, 3.24 m apart along the kerb; `by: photo` = under trees, seen on street photos of 2023 only. Models: `src/world/props/quay-models.js`. In `build.py`
the pavilions and the avenue lamps (they are the poles of the trolley wires) are never moved; bollards, light tubes and masts may stand right behind a kerb (0.05 m);
nothing stands on paint (`MARKS`); made-up street lamps near the real ones go. Tests: `test/quay.test.js`. Not there, because the photos do not say what it is:
four posts 0.9 m high on a grey panel at (-622, 898).

## Posts on the refuges (`refuge_posts.json`, w20u)

`[x, z, how known]`: a black post with yellow bands on nearly every refuge, 1.05 m high (`refugePost`, one instanced model). `photo`: on the street photos of 2024 (49 refuges, 9 of them without a
post); `laser`: points of 2025 over the refuge (they find 19 of 28 posts known from photos, and one that is none in ten without); `other half`: the partner at the same crossing has one; `street`:
most of the three nearest known refuges of that street have one. `build.py` takes a mapped bollard within 0.9 m away and leaves the post out where a mast stands. Test: `test/refuge-posts.test.js`.

## Statues and works of art (`statues.json`, w19)

By hand, same fields as `parks.json` plus `id` (OpenStreetMap) and `n` (name, for the reader only); an entry replaces the one of `parks.json` with the same id.
Models `src/world/props/statues.js`, sizes and colliders `parks.js`, test `test/statues.test.js`. Limits: 2,500 triangles near and 300 far per work,
45,000 near in all. Shapes follow free photos (Wikimedia Commons, Panoramax), which were for comparison only and are not in the repository; places and
heights the laser of 2025 where it shows the work (`by`). Plain figures, no portraits.

- Known from the laser or a text only, so the look is guessed: the lions (mane, face), Coubertin (face, pose of the arms), Unplugged (which instrument
  stands where), Citius (slab without letters), the Byron plate (lettering), the pliers of the Riponne, parts of the Olympic gateway.
- Direction guessed: Nurmi, Zatopek, Diadumenos, the gateway, Porta Italica, which end of Jappeloup is the head.
- Four figures without a name on the map share one plain athlete.
- Moved off the map's point, because the laser has them elsewhere: the woman by Botero (5.7 m), the seated figure of the Avenue du Theatre (2.8 m).
  The toad of Derriere-Bourg stands 1.1 m off, because the edge of the terrace lies too far back in the ground of the game.
- Not placed, because no free source shows them: the Chariot transbordeur, the sculptures at (84.8, -1079.3), (182.8, -657.2) and (177.6, -437.1), the
  painted wall Trompe l'oeil; and six stone balls where the laser shows nothing at the map's points.
- `CLOSED_WAYS` (parks.js) and `CLOSED` (pipeline/people/build.py) hold four short paths of the museum park that end at a statue: nobody walks on through it.
- The pool of Unplugged is fountain style 3 (`lowPool`: rim 0.44 m, no column).

After a change: `build.py`, the bushes, `guards.mjs`, then the people, in the order of `rebuild.sh city`.

## Fountains (`fountains.json`, w28, report 157)

`things`: the 51 fountains and basins one knows one by one, each with a model of its own: kind, place, direction, `r` (what others keep off) and `style` (4, or 5 = its jets are heard from afar). Places, outlines
and heights: laser of April 2025 (most basins were empty then, a few under their winter cover) and the aerial photo of 2023; how they look: free photos of 2004 to 2024, looked at only. Plans, sizes, colliders and
the pools that lie in an opening of the ground: `src/world/props/fountains.js`; models `fountain-models.js`. They come first in `build.py` and stay where they are; ways of the map that ran through one are bent
round it (`RESHAPE` in `pipeline/roads/build_roads.py`). What the map has besides as drinking water is one of the town's taps, a slim post (`drinkTap`, set by the map beside the path; `taps`: more of them);
`troughs`: a basin nobody has seen a picture of keeps the old trough of stone; `gone`: laser and aerial photo show that there is none. A fountain that is new on the map is named in the output of `build.py`.
`fountain_rings.mjs` keeps the blades of grass out of the basins. The basins with an outline along the lake belong to the shore layer (`pipeline/shore`), the Fontaine de la Justice to the statues.
Tests: `test/fountains.test.js` (points of the laser on every model, water between its walls, no ground in it, one bumps into it and can walk round it).

## The garden before the Casino de Montbenon (w29)

`casinoGarden`, `deckChair` and `fiveGlobe` in `places.json`. What grows there is no tree and no wild bush: the plan `src/world/props/casino-garden.js` gives the upright yews, the hedge with its windows, the slim
conifers and the flowers to the grass layer, and to the props layer the bodies that stand for them from afar and what stops a rider. `planted.json` takes the laser's trees away there, `pipeline/cover/montbenon.json`
has lawns, beds, kerbs and the place of broken slabs. The "benches" the map has along the hedge are deck chairs. Test: `test/casino-garden.test.js`.

## The square of the museums west of the station (w30)

`src/world/props/museum-square.js` holds what stands there as data: fourteen round slabs to sit on, as if cut out of the floor and laid down askew, slim lamps, the green engine; `build.py` reads it through node and
sets them where they are (`stay`). Places, tilt and heights: laser of 2025; sizes and planks: aerial photo of 2023; look: photos of 2019 to 2026. Six slabs are planted: their plants are records of the grass layer
(`slabPlants`), the laser had seen their tops. The rest is in the usual lists: benches, bins (`bin` joins those of the map) and a hydrant in `places.json`, racks in `RACKS_SEEN`, fences and hedges in `edges.json`.
The serpent of mosaics (`SERPENT`) is a seat, a tail and a neck along points: the upper side from the laser of 2025, breadths and tiles from a photo of September 2024 whose camera was fitted. It is a bench on the map
too: a seat with `artwork_type` is not drawn a second time. The seven young trees on the gravel stand in planted beds (`BEDS`: earth in `museum-square.json`, trees in `planted.json`, plants `bedPlants`, edging
`treeBed`), the thirty posts for bicycles along the railway are in `ROWS_SEEN`. Tests: `test/museum-square-things.test.js`, `test/venues.test.js`.

## Edges by hand (`edges.json`, w19)

Railings, chain-link fences and hedges along the edge of a pavement or a yard, traced on the laser points (0.5 to 1.3 m over the ground); what each is made of: free street photos.
`kind` is `railing`, `chainlink`, `balustrade` (stone: Esplanade de Montbenon), `none` (draws nothing, only takes away what the map or the laser puts within 0.7 m: the way in of the Royal Savoy, whose railing is part of its model), `wall` (`h` to the top of its coping),
`wallfence` (a wall `w` m high with a railing on it, both `h`; stands where it was measured, cars parked beside it do not push it back; w20x) or `hedge`, `h` its height, `w` a hedge's width, `p` its points. `build.py` adds railings and chain-link to `fences` (chain-link: height + 10 m, i.e. 100 in
the file, `CHAINLINK` in `src/world/props/format.js`; a balustrade: + 30 m, `BALUSTRADE`; its piers divide each line into even bays of about 4.5 m) and takes away any other
railing within 0.7 m of them; they are not cut at trunks, but stop at a way (`stats.edges_m_on_a_way`). The hedges go to `grass/build_mask.py`, which
drops what other hedges it finds within 1 m of them.
The crash barrier with a hand rail along the Chemin de Mont-Paisible (w20) is a `railing` here: the edge over the ramp of the hospital was open for 3.5 m, 2.9 m deep.

## Railings by rule (`guards.mjs`, w19)

Every edge people can reach above a drop of 1 m or more has a guard in Switzerland (SIA 358), but a thin railing is often neither in the map nor in the laser. `tools/open-edges.mjs`
walks from all public ways over the ground as the game builds it and lists the edges with and without a guard; `guards.mjs` puts a steel railing along those without. It runs near the
end of `rebuild.sh city`, reads the finished world and writes its railings to the end of `fences` in props.json (`guards`: how many), so it can run again at any time, but `build.py` alone drops them.
A height of 200 + h (`HUNG`) is a railing on the outer face of a wall whose top is all path: it stands on the higher ground beside it.
Checked against the unfiltered laser of 2025: something stands on 60 % of the edges it closes, on 67 % of those that had a guard already, on 26 % of a line 1.5 m further in: about 84 % right.
Nothing tells a hedge from a railing here: where the laser shows plants (about a fifth of the length) the game has a railing too.
No railing beside another one: a piece all of which has a railing within 0.5 m on its own level is left out; one that goes on past the end of a railing closes a gap and stays.
Its ends go on to what stands ahead of them within 0.9 m, a railing, a parapet or a house, and one shorter than 1 m stays only if both ends got there (w20: 116 of 1,013 stood as a
frame by itself, 0.3 to 1 m wide, beside the end of a wall; so did 34 of 1 to 1.5 m, with nothing at either end).
Before that, a mapped railing whose line runs just outside the wall it crowns goes from the foot of that wall to its top (`crowns`).

`guards.json`: `none` = places where it must not put one, `open` = edges over 3 m it cannot close, with the reason. `test/guards.test.js` allows no others.

## Borders: low walls and fences of front gardens (`borders.py`, `borders.json`, w20)

    <python with laspy> pipeline/props/borders.py --points <folder of the copc.laz tiles> <work>       # once per survey, TREES_SRC set
    COVER_SRC=... TREES_SRC=... .venv/bin/python -W ignore pipeline/props/borders.py <work>            # -> borders.json; 1 min; when survey or streets are new
    .venv/bin/python pipeline/props/border_edges.py [--put]                                            # pavements end at them (street_survey.json), then the streets again

`borders.json`: `[kind, m of wall, m in all, x, z, x, z ...]`; kinds `wall`, `wallfence` (iron fence on a low wall), `fence` (drawn as a steel railing). `build.py` puts them in after everything else and
leaves out what stands within 0.9 m of another wall, fence or retaining face, on a way, a door path (the path's width stays open), a dock, a trunk, along a house front, and
lines beside benches, bicycle stands or terrace tables, which the laser saw instead (`stats.borders_m_…`). In props.json a `wallfence` is one entry of `fences`: 1000 + 100 x wall + both, in dm (`ONWALL`, `format.js`).

The rule: most points of a 2.5 m stretch lie in a line 0.3 m wide (a car is 1.5 m and more, a row of bicycles 1.7 m), without holes, nothing over it (bus shelter, scaffold), 0.3 to 2.3 m high.
No ground seen through it: a wall; points more than 0.3 m above its top: a fence on it. How sure (street photos of 2024, aerial photo of 2023):

- Limits set on 66 places: 26 of 34 walls and fences found, 2 of 32 other things taken for one. The first unseen sample of 42 lines had 21 right, 5 wrong, 16 that nobody can tell in shade or under
  trees; the rule was then made stricter for short lone pieces. A second sample: 22 right, 2 wrong, 10 unknown (8 more had been in the first one).
- An iron fence on a low wall is often missing: the laser met no bar at 3 of 6 walls whose photo shows one, so the game has the wall alone. Those seen on photos: `topped` in `borders-not.json`. A line of which more than 0.6 lies in a painted place for cars (`stalls`, 0.35 m wider all round) is the side of a car and is left out.
- Known: place and height. Guessed: iron or wood or wire (only the density of the points tells), the colour, the stone of the wall.
- `borders-not.json`: what is no border. The Rue de Genève is left out whole: the survey of 2025 shows the barriers of the tram works there, 480 m of them.

## Small things of the street (`objects.py`, w19)

    .venv/bin/python -W ignore pipeline/props/objects.py <answer.json>   # Overpass answer to its QUERY -> objects.json (only when the map is new)

(Taken out by hand: the gates 12817107927 and 12817107941, the lift gates of the Royal Savoy, which its model has.) `objects.json`: [kind, x, z, OSM id] of cash machines, taxi ranks, car sharing, charging posts, pumps, repair stands, newspaper and dog bag boxes, signposts, lift gates, gates, cycle barriers,
blocks, bollards, toilets (a WC sign only), what hangs indoors left out. `build.py` calls `place()`: what hangs on a wall goes to the nearest drawn wall (`wall_spots.mjs`), beside doors and shop
windows; what stands goes to the nearest free ground, off kerbs, bays, parked cars, garage gates and doors; what would end up in a landmark or behind a drawn wall is dropped (`in_solid.mjs`, reads the finished
world: on a first build without buildings it lets everything pass). Counts: `stats.objectsNoRoom`, `stats.objectsMoved` (over 2 m from the map).
Kinds, sizes and lettering (`t`): `src/world/props/parks.js`; models `street-models.js`; the text of a sign is `parkText` in props.json: [row of `park`, name].

By rule, not measured: lift gates are up and gates open, so that a bicycle passes; the frames of cycle barriers stand at the edges of the way; bollards mapped in its middle stand in pairs 1.25 m
beside it; the pay machine of a car park (OSM `fee=yes`) stands on the edge towards the way in. The signs of the public car parks are a list by hand (`CAR_PARKS`), the largest height from OSM.

## Posts and small places (w21)

- `posts.json`: lamps, signals and signs whose true place laser or photo shows: `{"k", "from": as the map or the rule has it, "to", "by"}`; a lamp without `from` is on no map and
  stands before the rule puts one near it. `build.py` then looks at every other slim post: at
  least 1.2 m of pavement on its wider side (`PASS`), else it moves back to the wall or out to the kerb; a lamp we made up that finds no such place is left out. Test: `test/restes.test.js`.
- `places.json` with `"stay": 1`: stands in the roadway in reality too (the hut on the parking strip of the Quai de Belgique, the lift gate of the Tribunal fédéral). Models: `spot-models.js`.
- `bench` in `places.json` (w28): a bench of the usual kind seen on a photo. It stays where it stands, also on the asphalt of a path; the mapped ones move to the path's edge.
- `"t"` in `places.json` (w20x): what is written on it or hangs on it. For `signPole` and `zoneGateL/R`: `front;back`, the boards of each side from the top down joined by `+`, `-25` = 25 cm left free;
  the boards and how they are drawn: `src/world/props/panels.js`. `meter` and `hydrant` there join the parking meters and hydrants of the map.
- Triangles of a model that lie inside another solid part of it are not drawn (`showing` in `src/world/props/geometry.js`, w20x: a post in its block, limbs where they meet). Test: `test/props-hidden.test.js`.
- Gates of the 30 zones (`zoneGateL/R`; the letter: the side on which one rides past): 36. Sixteen stood out in the laser of 2025 as a block 1 m high with a narrow frame up to 3.1–3.6 m across the
  street, beside a painted ZONE or a zone sign; 20 more were found on street photos of 2024 along the edges of the zones and then in the laser. What hangs in them comes from the photo where one shows
  that side, else by rule: at the mouth of a one-way street the zone and the one-way board, elsewhere the zone and on the back its end. Two have a front of their own: Rue de l'Industrie (`zoneGateBareL`,
  no green square, bumps) and Avenue de Montagibert (a second block beside it, `gateBlock`). The game's own signs for the same within 30 m give way (`ZONE_GATES` in `build.py`).
