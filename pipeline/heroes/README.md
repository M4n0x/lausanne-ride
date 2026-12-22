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
