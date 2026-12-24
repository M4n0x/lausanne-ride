# Heroes pipeline

Hand-placed hero details for star landmarks → `public/data/heroes/heroes.json` (≈ 8 KB).

```sh
node pipeline/heroes/build.mjs              # < 1 s; keeps the terrace parapets already in the file
node pipeline/heroes/build.mjs --parapets   # also re-reads the terrace edges (after a terrain change)
.venv/bin/python pipeline/heroes/textures.py # heroes-molasse and heroes-carved PBR sets, ~10 s
node --test test/heroes.test.js
```

- **Escaliers du Marché**: three stair pieces (lower flights, upper flights, Rue Viret branch) chained from the
  OSM ways in `roads.json`, segment codes `S`/`F` (+`R` under the real timber roof, OSM `building=roof` ways
  44389807, 44389808, 342140385, 44176015). `clear`: side ways joining the stairs (roof posts keep clear).
  Heights are NOT baked: `src/world/heroes/profile.js` builds the walking profile from the runtime heightfield.
  Between the lower and the upper flights lies the passage under Rue Pierre-Viret, a tunnel of `pipeline/walls` (w17).
- **Cathédrale**: only its footprint id. The church itself is modelled in code, see Wave 15.
- **Fontaine de la Justice**: centre/radius of OSM way 140773248.

Dev helpers: `dump-buildings.mjs` (LOD2 triangles in a bbox), `hf.mjs` (terrain heights).

## Wave 6 (photoreal)

- Escaliers roof: `src/world/heroes/roof.js` splits each covered run into straight sections (Douglas–Peucker on the
  stair line, plan ±0.22 m and deck profile ±0.4 m; short pieces merged), each with a straight eave ≥ deck + 2.45 m
  and a ≥ 0.25 m step at joints. Dark old tiles (roof-tiles), dark timber (road-wood), trusses, rafters, handrails,
  one lantern per long section (the only emissive surface). Collider posts sit on the section beam lines.
- Materials: one mesh per material per group (near: escaliers + fountain; cathedral) → 11 draw calls. Vertex
  colours are real albedo; textured materials divide by the set's mean albedo when the maps arrive.

## Wave 9 (visual QA)
- **oldtown-14, parapets:** `parapets.mjs` finds terrace edges in two ways: OSM barrier=wall lines with a ≥ 0.8 m drop, and heightfield brinks in two zones (cathedral terrace, Esplanade du Château).
  - Each wall is ashlar, 0.44 m thick, its top 0.95 m above the plateau, with a molasse coping. Each segment gets a collider wall (`heroes:parapet`). The shared helper is `src/world/heroes/parapets.js`.
  - Terrain stage 11 (condition_corridors.py) reads these lines and sharpens the bank. Re-run this build with `--parapets` after a terrain change.
- **oldtown-24, fountain:** the round 3-step platform is now an octagonal plinth 0.3 m wider than the basin, plus one octagonal step only where the paving falls more than 0.25 m. Parabolic `water` jets with scrolling streaks.

## Wave 15 (Notre-Dame modelled whole)

- `src/world/heroes/cathedral.js` draws the whole church and replaces swissBUILDINGS3D building 722 (hidden, its
  colliders stay). `cath-kit.js` is the geometry kit (cathedral axes u east, v south; openings really cut),
  `cath-material.js` the stone and tile shaders (stains, rain streaks and damp foot in world space, so nothing repeats).
- Two details from one source: near ≤ 120,000 triangles, far ≤ 12,000 beyond 250 m. The far mesh also casts the near
  model's shadow in the wide cascade. Extra solids for buttresses and portal piers: `cathedralSolids()`.
- Dimensions: the surveyed LOD2 shape (walls, ridges, spire tops), completed with the drawings the Canton of Vaud
  published on vd.ch about the cathedral's roofs (roof plan, cross-section), the belfry (sections) and the nave with the
  painted portal (bay elevation, porch section, south elevation). Photographs were used to compare, none is included.
- Textures `heroes-molasse` (5.6 m tile) and `heroes-carved` (four rows of ornament): procedural, our own work, CC0.
