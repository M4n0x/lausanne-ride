# Heroes pipeline

Hand-placed hero details for star landmarks → `public/data/heroes/heroes.json` (≈ 8 KB).

```sh
node pipeline/heroes/build.mjs      # < 1 s
node --test test/heroes.test.js
```

- **Escaliers du Marché**: three stair pieces (lower flights, upper flights, Rue Viret branch) chained from the
  OSM ways in `roads.json`, segment codes `S`/`F` (+`R` under the real timber roof, OSM `building=roof` ways
  44389807, 44389808, 342140385, 44176015). `clear`: side ways joining the stairs (roof posts keep clear).
  Heights are NOT baked: `src/world/heroes/profile.js` builds the walking profile from the runtime heightfield.
- **Cathédrale**: LOD2 stone walls decoded from `buildings.bin.gz` (`lod2.mjs`), grouped into planar facets with
  a coverage mask (`facets.mjs`); lancets per ~5.2 m bay where the wall is covered and open air is in front,
  buttresses between bays on walls standing on the ground, the rose on the south transept, the Portail peint
  on the south porch.
- **Fontaine de la Justice**: centre/radius of OSM way 140773248.

Dev helpers: `dump-buildings.mjs` (LOD2 triangles in a bbox), `hf.mjs` (terrain heights).

## Wave 6 (photoreal)

- Escaliers roof: `src/world/heroes/roof.js` splits each covered run into straight sections (Douglas–Peucker on the
  stair line, plan ±0.22 m and deck profile ±0.4 m; short pieces merged), each with a straight eave ≥ deck + 2.45 m
  and a ≥ 0.25 m step at joints. Dark old tiles (roof-tiles), dark timber (road-wood), trusses, rafters, handrails,
  one lantern per long section (the only emissive surface). Collider posts sit on the section beam lines.
- Cathedral features added by the pipeline: `triplet` (3 round-arched windows under the rose, replacing the two
  rose lancets), rose `top`/`face` (square frame + blind arcade gallery), portal `top` (porch screen height),
  `pinnacle` (LOD2 turret apexes with ≥ 2 twins 8–16 m away and a cap ≥ 1.5 m: lantern tower + belfry).
- Materials: one mesh per material per group (near: escaliers + fountain; cathedral) → 11 draw calls. Vertex
  colours are real albedo; textured materials divide by the set's mean albedo when the maps arrive.
- Porch: the glazed screen stands 1.25 m in front of the LOD2 porch face (collider polygon `cathedral:porch`), with
  the painted portal (column figures, voussoirs, tympanum) behind semi-transparent glass.

## Wave 9 (visual QA)
- **oldtown-17, west façade:**
  - Portail Montfalcon (`montfalcon` feature): deep stepped arch, ogee gable, trumeau Virgin, apostles, archivolt statuettes, oak doors.
  - Buttresses at the west-massif edges.
  - `facing` features: coursed ashlar in the `hero-stfrancois-molasse` PBR set, with plinth and string course.
- **oldtown-14, parapets:** `parapets.mjs` finds terrace edges in two ways: OSM barrier=wall lines with a ≥ 0.8 m drop, and heightfield brinks in two zones (cathedral terrace, Esplanade du Château).
  - Each wall is ashlar, 0.44 m thick, its top 0.95 m above the plateau, with a molasse coping. Each segment gets a collider wall (`heroes:parapet`). The shared helper is `src/world/heroes/parapets.js`.
  - Terrain stage 11 (condition_corridors.py) reads these lines and sharpens the bank. Re-run this build after a terrain change.
- **oldtown-24, fountain:** the round 3-step platform is now an octagonal plinth 0.3 m wider than the basin, plus one octagonal step only where the paving falls more than 0.25 m. Parabolic `water` jets with scrolling streaks.
