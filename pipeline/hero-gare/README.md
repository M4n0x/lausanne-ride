# pipeline/hero-gare

`node pipeline/hero-gare/build.mjs` writes `public/data/hero-gare/gare.json` (≈49 KB). It takes about 5 s.

## Inputs

All inputs are existing repo data; nothing is downloaded.

- `public/data/buildings/buildings.bin.gz` (LOD2 triangles grouped by footprint id, via `lod2ids.mjs`).
- `public/data/rail/rail.json.gz` (platforms).
- `public/data/roads/roads.json` (ways for the collider corridors and the column checks).
- The heightfield.

## Steps

1. Fit the station frame from the two largest wall facets (θ = 12.478°). The origin is the west and north wing
   walls.
2. Measure the wings, hall, pavilions and big-hall roof (eaves, ridges, faces). Extract the west annex walls and roof.
3. Sample the platforms (u, v, width, top) and the canopy sections from the LOD2 canopy triangles.
4. Build the colliders: a 0.5 m raster of the ground footprint (rectangles, round bays, annex hull) minus corridors.
   - Ways that cross the footprint get a corridor with half-width ≥ 1.5 m.
   - Ways within 0.6 m of a wall face get a 1.0 m corridor.
   - `interior`: walls, ceiling and doors at both ends, only for ways with building 1.6 m all round them (not for those that
     brush the facade) and not in the hall's two vestibules, which the model draws itself.
   - The raster boundary is then merged into wall runs.
5. Shift columns: any canopy column on a ground-level way is moved 1.5–3 m along the platform or split into a
   pair flanking the opening.

Other scripts:

- `views.mjs` writes `reports/hero-gare/views.json`, the camera poses for `tools/shot.mjs`.
- `vite-nohmr.config.mjs` is a dev server on port 5286 without HMR, for stable screenshots while other agents edit.

## The square in front (w19)

`src/world/hero-gare/square.js` draws what stood on the Place de la Gare in spring 2020: the glass roofs of the four stops, the two pavilions, the low walls of the island, two poster columns, the stone
discs of the fountains in both roundabouts and the long roof over the bicycles in the east. Places from SWISSIMAGE 2020, heights by eye from photos. It needs no data file: the ground gives the heights.
