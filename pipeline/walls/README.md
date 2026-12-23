# Retaining walls (Wave 9)

`build.py` → `public/data/walls/walls.json.gz` (~53 KB), drawn by `src/world/walls/` (2 merged meshes:
rubble stone `hero-lakeside-rubble`, concrete portals `props-limestone`) with colliders in
`src/world/walls/colliders.js`.

Sources: OSM `barrier=retaining_wall` (low side read from the DTM), way-edge banks (`bank`, ground rises
> 1.6 m beyond a rideable way) and drops (`drop`, falls > 1.8 m; carries a 1 m parapet), hand-placed
`SPOTS` (Beau-Rivage), and road tunnel portals. No wall point stands on a riding surface (+0.3 m), in a
building, on a bridge deck, in a dock keep-out or at the lake (`test/walls.test.js`).

Order (terrain stage 12 makes the ground step under the walls):

```sh
.venv/bin/python pipeline/walls/build.py                    # lines + heights
.venv/bin/python pipeline/terrain/condition_corridors.py    # stage 12 reads the lines
.venv/bin/python pipeline/walls/build.py --heights          # keep the lines, re-sample heights
.venv/bin/python pipeline/water/build_quays.py && .venv/bin/python pipeline/landmarks/build.py
```

Sports pitches for the ground shader: `.venv/bin/python pipeline/ground/build_pitches.py` →
`public/data/terrain/pitches.json` (OSM leisure=pitch / track as oriented rectangles).
