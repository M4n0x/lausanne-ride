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
between it and its street (`walled_off`; a bus shelter goes down to the pavement or is left out, `SHELTERS_SEEN` are set by the photo), and nothing stands in one (`in_wall`; mapped lamps keep their place).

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

## Edges by hand (`edges.json`, w19)

Railings, chain-link fences and hedges along the edge of a pavement or a yard, traced on the laser points (0.5 to 1.3 m over the ground); what each is made of: free street photos.
`kind` is `railing`, `chainlink`, `balustrade` (stone: Esplanade de Montbenon), `none` (draws nothing, only takes away what the map or the laser puts within 0.7 m: the way in of the Royal Savoy, whose railing is part of its model) or `hedge`, `h` its height, `w` a hedge's width, `p` its points. `build.py` adds railings and chain-link to `fences` (chain-link: height + 10 m, i.e. 100 in
the file, `CHAINLINK` in `src/world/props/format.js`; a balustrade: + 30 m, `BALUSTRADE`; its piers divide each line into even bays of about 4.5 m) and takes away any other
railing within 0.7 m of them; they are not cut at trunks, but stop at a way (`stats.edges_m_on_a_way`). The hedges go to `grass/build_mask.py`, which
drops what other hedges it finds within 1 m of them.

## Railings by rule (`guards.mjs`, w19)

Every edge people can reach above a drop of 1 m or more has a guard in Switzerland (SIA 358), but a thin railing is often neither in the map nor in the laser. `tools/open-edges.mjs`
walks from all public ways over the ground as the game builds it and lists the edges with and without a guard; `guards.mjs` puts a steel railing along those without. It runs near the
end of `rebuild.sh city`, reads the finished world and writes its railings to the end of `fences` in props.json (`guards`: how many), so it can run again at any time, but `build.py` alone drops them.
A height of 200 + h (`HUNG`) is a railing on the outer face of a wall whose top is all path: it stands on the higher ground beside it.
Checked against the unfiltered laser of 2025: something stands on 60 % of the edges it closes, on 67 % of those that had a guard already, on 26 % of a line 1.5 m further in: about 84 % right.
Nothing tells a hedge from a railing here: where the laser shows plants (about a fifth of the length) the game has a railing too.
No railing beside another one: a piece all of which has a railing within 0.5 m on its own level is left out; one that goes on past the end of a railing closes a gap and stays.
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

- `posts.json`: lamps, signals and signs whose true place laser or photo shows: `{"k", "from": as the map or the rule has it, "to", "by"}`. `build.py` then looks at every other slim post: at
  least 1.2 m of pavement on its wider side (`PASS`), else it moves back to the wall or out to the kerb; a lamp we made up that finds no such place is left out. Test: `test/restes.test.js`.
- `places.json` with `"stay": 1`: stands in the roadway in reality too (the hut on the parking strip of the Quai de Belgique, the lift gate of the Tribunal fédéral). Models: `spot-models.js`.
