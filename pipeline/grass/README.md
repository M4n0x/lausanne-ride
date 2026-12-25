# Grass

```sh
node pipeline/cover/install.mjs && node pipeline/grass/paved.mjs   # needs both
.venv/bin/python pipeline/grass/build_mask.py   # ≈ 40 s, cached inputs only → public/data/grass/
node --test test/grass.test.js
```

Re-run when roads.json / areas.bin.gz, building footprints, the water mask or docks.json change.
Debug overlays (photo + density in green, length in red, hedges magenta, dropped crown edges red): `reports/grass/pipeline/`.

- **Where**: the lawns of the ground cover (`pipeline/cover`, clean outlines). The game cuts the blades at the outline itself and at the
  streets' own meshes (`src/world/terrain/cover.js`). `tiles.bin.gz` (4 m) tells it which tiles have grass, how dense (thinner under crowns)
  and how long. `mask.bin.gz` (1 m: a square metre with any lawn, off streets, houses and water) serves the other build steps and the tests.
- **Length** (2 m, 8 levels, 0–0.6 m): pitches 4 cm, lawns/gardens 6, parks 8.5, gardens/verges 11,
  meadows/forest 30+; slopes > 18° grow long (unmown banks); dry yellow photo patches longer.
- **Plants of measured gardens**: `gardens.bin.gz` (`pipeline/cover/garden.py`). Shrubs of the other beds are placed by the game.
- **Hedges** stand beside fences, railings and walls, never in them: `off_fences` moves them to their bed's side.
- **Hedges**: nDSM 0.7–2.8 m, green, thin elongated components → ≤ 5 m segments, minus those under
  tree crowns (pipeline/trees/measured.json.gz), minus crown skirts: inside a trees-layer crown
  (trees.bin.gz: crownR = radius × 1.1) whose bottom (crownBase) hangs at hedge height, or with > 45 % of a
  1.2 m band around them in canopy ≥ 1.5 m taller (LiDAR). Dropped ones: red in the overlays,
  `reports/grass/pipeline/crown-edges.json`.
- **Bushes and banks** of the whole city: `bushes.bin.gz`, made by `pipeline/trees/bushes.mjs` after this step (it keeps clear of the hedges).
Runtime: `src/world/grass/` (format.js documents the files).
