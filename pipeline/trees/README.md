# Trees

```sh
.venv/bin/python pipeline/trees/extract.py   # data-raw/osm/osm.json -> data-raw/trees/local.json (pyproj)
node pipeline/trees/build.mjs                # -> public/data/trees/trees.bin.gz
node --test test/trees.test.js
```

Re-run `build.mjs` whenever the heightfield, building footprints or `roads.json` change.
Deterministic. Format: see `src/world/trees/format.js`.

- Mapped OSM trees / tree rows (every 8 m) are nudged off carriageways; dropped only if that fails
  or they end up in a building or the lake.
- Generated (Poisson-disk, min distance): wood/forest 5.6 m, scrub 4.5, park 14, garden 13,
  cemetery 11, grass 24; kept clear of roads, rails, squares, buildings, pitches, parking, water.
