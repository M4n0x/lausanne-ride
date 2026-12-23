# Fix round 4 (w11): MCBA hero model

Owner: hero-lakeside agent. The MCBA is a new site in the hero-lakeside layer, alongside the Musée Olympique, the Tour Haldimand and the Église Anglaise. It uses the same kit, materials, LOD switch and collider path, so no shared file changed.

Reference photos are Commons CC BY-SA, saved in `ref/`, which is git-ignored. `ref/sources.tsv` lists them.

The volume is measured from:
- swissBUILDINGS3D LOD2 for id 1216: one flat roof at 469.1 m over a 145.6 × 20.6 m box;
- OSM way 421614066 (the museum, 22.1 m);
- OSM way 44180511, the surviving 1911 locomotive-hall gable: grey, 16 m, a tiled saddle roof with the ridge running across. This is the small building the generic footprint had merged into the museum.

## Findings

| id | status | before → after | note |
|---|---|---|---|
| gare-w11-01 (high) | **fixed** | `shots/before/v01-mcba-cu04.png` → `shots/after/v01-mcba-cu04.png`; `shots/before/v01c-mcba-south-tracks.png` → `shots/after/v01c-mcba-south-tracks.png`; side by side: `pairs.jpg` | The generic block (id 1216) is hidden and replaced by one closed pale-grey long-brick volume, so the overhanging upper box is gone. The broken beige triangle was the old hall's gable merged into the footprint; it is now modelled properly: ashlar walls, a tiled saddle roof, the large round-arched window with glazing bars, and a stone archivolt. |
| gare-w11-23 (north façade) | **fixed** | `shots/before/v01b-mcba-north-facade.png` → `shots/after/v01b-mcba-north-facade.png`, plus `shots/after/m4-entrance.png` | The plaza side now has 95 full-height brick fins in real relief (0.45 m wide, 0.85 m deep, 1.5 m pitch), a few tall glazed bays between them, the fair-faced concrete entrance box in the middle (fins continue above it), and a tall door slot at the east corner. The east gable carries the incised outline of the old locomotive hall. |
| ouchy-w11-11 | not fixed | – | Not attempted, to keep within budget. This is the water/quays area, which has no owner this round. |
| ouchy-w11-13 ×4 | not fixed | – | Not attempted, to keep within budget. This is the boats area, which has no owner this round. |

## What was built

- **`src/world/hero-lakeside/mcba.js`** (new): `buildMcba` and `mcbaColliders`. The plan and heights are documented in `MCBA`, using a local frame with its origin at the museum's south-west corner and the a-axis 19° along the tracks.
  - **Plaza (north) side:** a brick back wall with fins; glazed bays with reveals, frames and transoms; the entrance box with its passage, soffit and glazed doors; the east door slot.
  - **Trackside (south) wall:** blind brick on a concrete plinth.
  - **Gables:** blind, with the hall outline on the east one.
  - **Roof:** flat, behind a coped parapet, with three roof-light strips.
  - **Far LOD:** plain walls plus the fins' front faces only, so the striped façade still reads from Montbenon.
- **Data:** a `mcba` site in `pipeline/hero-lakeside/build.mjs` (ids [1216], frame, nearDist 260 m). `public/data/hero-lakeside/lakeside.json` grows from 1.0 KB to 1.3 KB.
- **Texture:** a new CC0 PBR set, `public/data/materials/hero-lakeside-brick/` (112 KB). It is own work, made by `pipeline/hero-lakeside/textures.py brick`: long-format 0.48 × 0.063 m bricks in stretcher bond. `source.json` carries the licence.
- **Material list:** `layout.js` gets an eighth material, `brick`; `index.js` gets its roughness.
- **Colliders:** the generic footprint collider stays. On top of it, a body box covers the fin zone, which reaches up to 2 m outside the footprint. The entrance box gets its two walls and a roof slab; its passage stays open up to the glazed doors.

## Budget

| | before | after |
|---|---|---|
| draw calls (hero-lakeside) | ≤ 7 | ≤ 8 (+1 brick batch, only while a site using it is in view) |
| MCBA triangles, near | – | 3.8k (brick 936 = fins, metal 1.9k = glazing frames, the rest is walls and the hall gable) |
| MCBA triangles, far | – | ~220 |

- The generic building's triangles for id 1216 are dropped by `hiddenBuildings`.
- There are no per-frame allocations: the LOD switch is one distance test per site, as before.

## Tests

- `node --test test/hero-lakeside.test.js`: **7/7 pass**.
  - The suite now covers 4 sites and 8 materials, and checks the brick set's licence and size.
  - A new MCBA test checks that the fins stand proud of the north wall along the whole length, that the far LOD stays cheap, and that the colliders exist.
  - The tests read nothing from `data-raw/` (`build.mjs` does, but it is a pipeline script, not a test).
- `CI=true npm test`: **329/330 pass**. The one failure is `test/trees.test.js` ("tree in lake 601.4,1030.4"). It comes from the trees data another fixer is changing right now (`public/data/trees/trees.bin.gz` is modified in the working tree) and is not related to this change.

## For other owners

- **buildings:** `pipeline/buildings/build.py:81` `BLIND_BRICK['Musée Cantonal des Beaux-Arts']` no longer shows, because id 1216 is hidden by hero-lakeside. It can stay or go.
- **water/quays, boats:** ouchy-w11-11 and ouchy-w11-13 are still open; see the table above.

Screenshots: static build in `/tmp/fix4-mcba`, served on port 4315. The server has been stopped. Views are in `views.json`.
