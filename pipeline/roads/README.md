# Roads pipeline

Streets, paths, squares, steps and bridges for the `roads` layer.

## Regenerate

```sh
# from the repo root; needs data-raw/osm/osm.json, data-raw/overture/segment.geojson
# and the baked terrain (public/data/terrain/height.bin + meta.json)
.venv/bin/python pipeline/roads/build_roads.py      # ~3 s
node --test test/roads.test.js                       # contract + Grand-Pont + budget checks
```

Re-run it whenever the OSM extract **or the terrain heightfield** changes (bridge deck heights,
approach decks and the draped square triangulation are computed against `height.bin`).

## Inputs

- `data-raw/osm/osm.json` — Overpass `out body geom`. Primary geometry: every `highway=*` way with a
  node inside the core area (+10 m), trimmed to the contiguous node range near it.
  WGS84 → LV95 with pyproj (EPSG:4326 → 2056), then `x = E − 2538250`, `z = 1151750 − N`,
  rounded to 0.1 m *before* any height is sampled (so consumers see exactly what was checked).
- `data-raw/overture/segment.geojson` — matched to OSM ways through `sources[].record_id`
  (`w<id>@<version>`). Used to fill missing `name` / `surface` / `width` and to cross-check
  bridge/tunnel flags and classes (counts in `reports/roads/pipeline.json` → `overture`).
- `man_made=bridge` outlines (Grand-Pont, Pont Chauderon, Pont Charles-Bessières, Pont Marc-Dufour…),
  `place=square` outlines, buildings (for the paved "canyon fills"), railways (pier placement).

## Outputs (`public/data/roads/`)

| file | what |
|---|---|
| `roads.json` | ARCHITECTURE §6. All highway ways incl. footways/steps/tunnels (flagged). `nodes` = OSM node ids, `pts` = local x,z (0.1 m), bridges carry `ys` (deck heights per node). Extra optional fields: `area`, `indoor`, `footway` (`sidewalk`/`crossing`/`traffic_island`), `marked` (crossings), `lanes`, `stepCount`, `laneMarkings:false`. |
| `render.json` | render hints: footways lying in paved squares (`inSquare`), steep lift/stair stubs on bridges (`lift`, not drawn). |
| `bridges.json` | `structures[]` (deck stations `x,z,y,uL,uR`, style `arch/beam/foot/low`, piers, arches) and `decks[]` for the collision world (structure decks with outer railings, per-way riding decks, short approach decks). |
| `areas.bin.gz` | paved squares, pre-triangulated by intersecting the area polygons with the terrain grid triangles (A,C,B)/(B,C,D) → exact drape. int32 header `[groups, (mat, nVerts, nTris)…]`, then per group int16 x,z × 20 and uint32 indices. |

Report: `reports/roads/pipeline.json` (counts, Overture contribution, every bridge chain with ends,
clearances, approach decks).

## Bridge heights

1. Bridge ways are chained end-to-end (same name, same road/foot class, exactly two chain ways at
   the joint).
2. Chains are solved in priority order (primary → … → footways, longer first). The deck is linear in
   arc length between the two chain ends. An end takes
   - the deck height of an already solved bridge if it lands on one (T-junctions such as
     Passerelle Lucy-Dutoit / Passerelle du Grand-Pont on Grand-Pont), else
   - the terrain height of the end node, unless the 2 m DTM puts the valley cliff right on that node
     (|h(node) − h(3 m along the joining street)| > 0.6 m): then the street's height 3 m back is used
     and a short flat *approach deck* bridges the cliff (Grand-Pont SE end, Chauderon, Bessières…).
3. Nodes are clamped ≥ terrain + 5 cm; ways lying on a `man_made=bridge` outline are snapped to that
   structure's deck so carriageway and pavements agree.
4. Piers: evenly spaced (arch 11.5 m, beam 24 m, footbridge 16 m), spacing/phase searched to keep
   them off the streets and railway tracks underneath. Grand-Pont gets stone arches between piers.
