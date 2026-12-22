# Street furniture pipeline

    .venv/bin/python pipeline/props/build.py

Inputs: `data-raw/osm/osm.json`, `public/data/roads/roads.json`, `public/data/terrain/{meta.json,height.bin}`.
Output: `public/data/props/props.json` (decimetre integers, local frame; `stats` holds counts and skips).
Re-run whenever roads.json changes: walls/fences and posts are filtered against the road corridors.

Retaining walls are dropped (the DTM already makes them steep). Wall/fence ways are cut into <= 3 m
pieces; a piece within (half width + 0.3 m) of any non-tunnel way is dropped.
