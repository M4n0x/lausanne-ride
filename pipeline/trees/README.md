# Trees

```sh
.venv/bin/python pipeline/trees/extract.py   # data-raw/osm/osm.json -> data-raw/trees/local.json (pyproj)
node pipeline/trees/build.mjs                # -> public/data/trees/trees.bin.gz
node --test test/trees.test.js
```

Re-run `build.mjs` whenever the heightfield, building footprints, `roads.json` or `docks.json` change.
Ground y is taken from the heightfield at load, so terrain edits alone need no rebuild.
Trunks keep half-width + 0.8 m from every way, 3 m from dock rows, and clear of the 10 m behind each dock spawn.
Deterministic. Format: see `src/world/trees/format.js`.

- Mapped OSM trees / tree rows (every 8 m) are nudged out of way corridors; dropped if that fails
  or they end up in a building, the lake or a dock clear zone.
- Generated (Poisson-disk, min distance): wood/forest 5.6 m, scrub 4.5, park 14, garden 13,
  cemetery 11, grass 24; kept clear of roads, rails, squares, buildings, pitches, parking, water.
