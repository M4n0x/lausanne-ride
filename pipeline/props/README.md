# Street furniture pipeline

    .venv/bin/python pipeline/props/build.py

Inputs: `data-raw/osm/osm.json`, `public/data/roads/roads.json`, `public/data/docks/docks.json`, `public/data/terrain/{meta.json,height.bin}`.
Output: `public/data/props/props.json` (decimetre integers, local frame; `stats` holds counts and skips).
Re-run whenever roads.json changes: walls/fences and posts are filtered against the road corridors.

Retaining walls are dropped (the DTM already makes them steep). Wall/fence ways are cut into <= 3 m
pieces; a piece within max(half width + 0.6, 1.7) m of any non-tunnel way, or 1.5 m of a dock, is dropped.
Re-run when docks.json changes too.

`clear.json`: [x, z] spots where the robot cyclist still got stuck on a prop; 2.5 m around each is kept empty.

    .venv/bin/python pipeline/props/textures.py   # CC0 ambientCG sets -> public/data/materials/props-*

build.py also reads `public/data/buildings/footprints.bin.gz` (lanterns, terraces): re-run after buildings change.
Street-name plates and wall lanterns go on footprint corners, but the game does not draw a wall at every corner (landmark
models, open ground floors). `node tools/wall-mounts.mjs <dev server url> --write` finds the ones hanging in the air and adds
their corners to `no_wall.json`; `build.py` then takes the next corner. Repeat until it reports none (w15: 68 -> 0).

    .venv/bin/python pipeline/props/fetch_city.py  # hydrants, stops, bollards... -> data-raw/props/city.json

Also reads roads/busstops.json and traffic/trolleybus_routes.json.
