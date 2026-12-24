# Street furniture pipeline

    .venv/bin/python pipeline/props/build.py

Inputs: `data-raw/osm/osm.json`, `public/data/roads/roads.json`, `public/data/docks/docks.json`, `public/data/terrain/{meta.json,height.bin}`.
Output: `public/data/props/props.json` (decimetre integers, local frame; `stats` holds counts and skips).
Re-run whenever roads.json changes: walls/fences and posts are filtered against the road corridors.

Retaining walls are dropped (the walls layer draws them). Wall/fence ways are cut into <= 3 m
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
between it and its street (`walled_off`), and nothing stands in one (`in_wall`; mapped lamps keep their place).
