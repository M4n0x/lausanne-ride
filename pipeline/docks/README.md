# Docks pipeline

Generic bike-share docks (no PubliBike / Lime / Velospot names or marks) at former station sites and
main squares.

```sh
node pipeline/docks/build.mjs                 # full placement (~15 min) → public/data/docks/docks.json, reports/docks/pipeline.json
node pipeline/docks/build.mjs --spawns-only  # keep dock positions, re-pick spawns only (fast) after new obstacles
node pipeline/docks/build.mjs --only milan    # (re)place one square of SQUARES, all other docks stay as they are (seconds, no raw data)
node --test test/docks.test.js
```

A square with `within` (m) in `SQUARES` was laid out anew: `--spawns-only` too looks for a new place when the dock stands further than that from the seed.

## Stations whose place is known (`SITES`, w20)
The search only knows what is free. Where the map, the aerial photo and the laser show the row itself, it stands in `SITES` in build.mjs: `kerb` = the two ends of
the row at the kerb [x, z, x, z] with the street on the right of the way from the first to the second, `out` = the direction of a painted line from the kerb outwards,
`capacity` = the number of bays. The build stops if a house or a deck is there: then one of the two is wrong. Mirabeau (Avenue de la Gare, report 150) was the
first: the search had put it 31 m away in a back yard.

Re-run when buildings, roads, trees or props colliders change (placement is checked against them).

## Inputs
- `data-raw/docks/osm_<date>.json` — Overpass attic queries (2021-06, 2022-06, 2023-06, 2024-06, 2025-03):
  `[date:"…"];nwr["amenity"="bicycle_rental"](46.500,6.617,46.528,6.651);out tags center;`
  Only bike-share stations (PubliBike network/operator) are used; their names are replaced by short local ones.
- `data-raw/overture/place.geojson` — the leftover "Station Publibike Gare…" place (merged into "Gare").
- Squares from `CONFIG.places` / OSM `place=square` fill the gaps (see `SQUARES` in build.mjs).

## Placement
Each seed searches ≤ 45 m around it (1 m grid, nearest first) for a dock whose footprint (posts row,
parked bikes, terminal, +0.4 m) is on terrain (no deck, no water), outside buildings, clear of every
collider (buildings, bridges, trees, props), ≥ 0.5 m from any carriageway edge and ≥ 1 m from steps,
with ≤ 1.3 m height range. The row is parallel to the nearest street. The spawn pose is 3.4 m beside the
row on the bikes' side, facing along the row in the direction with the longer clear ride (≥ 12 m of
rideable ground: no obstacle, no step > 0.45 m per metre, no water/steps). Score = distance from seed
+ penalties (far from a street, uneven, short clear run).

## Output fields (ARCHITECTURE §6 plus)
- `street` — nearest street name (for HUD/debug).
- `alsoSources` — other seeds merged into this dock.
- `attribution` — OSM / Overture.
- `step` (m from post to post), `slant` (how far the bicycles stand turned from square to the row, rad), `totem` [m along the row, m behind it: where the
  terminal stands], `painted` (white lines between the bays): only at a station of `SITES`; without them the common row (`src/world/docks/layout.js`).
Runtime adds `visited` (boolean) to each `ctx.docks` entry.

Geometry shared by pipeline, colliders and renderer: `src/world/docks/layout.js`.
