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

`clear.json`: [x, z] spots where the robot cyclist still got stuck on a prop; 2.5 m around each is kept empty.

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
`yardGate`, `yardWall`: the entrance of the school yard beside the Escaliers des Grandes-Roches (report 80). Laser 2025: a wall 0.85 m high from the
house, an opening of 2.3 m with one thin return 1.8 m up at its side, a pier 1.85 m high. That a gate hangs there and is shut is what the user remembers:
OpenStreetMap has neither a gate nor an access tag. `CLOSED_WAYS` (src/world/props/parks.js) keeps routes and people out of the yard.

`quay.json` (by hand, same fields): the harbour front of Ouchy, x -760 … -250, z 640 … 1000. Places from the laser survey of 2025 (post by post), bollards from the
photo from above, 3.24 m apart along the kerb; `by: photo` = under trees, seen on street photos of 2023 only. Models: `src/world/props/quay-models.js`. In `build.py`
the pavilions and the avenue lamps (they are the poles of the trolley wires) are never moved; bollards, light tubes and masts may stand right behind a kerb (0.05 m);
nothing stands on paint (`MARKS`); made-up street lamps near the real ones go. Tests: `test/quay.test.js`. Not there, because the photos do not say what it is:
four posts 0.9 m high on a grey panel at (-622, 898).

## Edges by hand (`edges.json`, w19)

Railings, chain-link fences and hedges along the edge of a pavement or a yard, traced on the laser points (0.5 to 1.3 m over the ground); what each is made of: free street photos.
`kind` is `railing`, `chainlink` or `hedge`, `h` its height, `w` a hedge's width, `p` its points. `build.py` adds railings and chain-link to `fences` (chain-link: height + 10 m, i.e. 100 in
the file, `CHAINLINK` in `src/world/props/format.js`); they are not cut at trunks, but stop at a way (`stats.edges_m_on_a_way`). The hedges go to `grass/build_mask.py`, which
drops what other hedges it finds within 1 m of them.

## Railings by rule (`guards.mjs`, w19)

Every edge people can reach above a drop of 1 m or more has a guard in Switzerland (SIA 358), but a thin railing is often neither in the map nor in the laser. `tools/open-edges.mjs`
walks from all public ways over the ground as the game builds it and lists the edges with and without a guard; `guards.mjs` puts a steel railing along those without. It runs near the
end of `rebuild.sh city`, reads the finished world and writes its railings to the end of `fences` in props.json (`guards`: how many), so it can run again at any time, but `build.py` alone drops them.
A height of 200 + h (`HUNG`) is a railing on the outer face of a wall whose top is all path: it stands on the higher ground beside it.
Checked against the unfiltered laser of 2025: something stands on 60 % of the edges it closes, on 67 % of those that had a guard already, on 26 % of a line 1.5 m further in: about 84 % right.
Nothing tells a hedge from a railing here: where the laser shows plants (about a fifth of the length) the game has a railing too.
`guards.json`: `none` = places where it must not put one, `open` = edges over 3 m it cannot close, with the reason. `test/guards.test.js` allows no others.
