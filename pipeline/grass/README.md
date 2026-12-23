# Grass

```sh
.venv/bin/python pipeline/grass/build_mask.py   # ≈ 40 s, cached inputs only → public/data/grass/
node --test test/grass.test.js
```

Re-run when roads.json / areas.bin.gz, building footprints, the water mask or docks.json change.
Debug overlays (photo + density in green, length in red, hedges magenta, dropped crown edges red): `reports/grass/pipeline/`.

- **Density** (1 m, 4 levels): photo greenness (lower threshold inside OSM lawns/parks, for dry grass) ×
  "ground level" (swissSURFACE3D − swissALTI3D < 0.9 m, or flat in a 12 m grey opening of the DSM: lawns
  on garage roofs such as Montbenon) − roads (width + 0.4 m), road areas, the roads layer's paved squares,
  buildings, water (< 1.6 m from the shore), docks, pools, tracks, non-grass pitches, parkings. Under
  tree crowns: a thinner shade lawn where the open ground around is lawn (always in mapped parks).
- **Length** (2 m, 8 levels, 0–0.6 m): pitches 4 cm, lawns/gardens 6, parks 8.5, gardens/verges 11,
  meadows/forest 30+; slopes > 18° grow long (unmown banks); dry yellow photo patches longer.
- **Hedges**: nDSM 0.7–2.8 m, green, thin elongated components → ≤ 5 m segments, minus those under
  LiDAR tree crowns (data-raw/trees/lidar.json), minus crown skirts: inside a trees-layer crown
  (trees.bin.gz: crownR = radius × 1.1) whose bottom (crownBase) hangs at hedge height, or with > 45 % of a
  1.2 m band around them in canopy ≥ 1.5 m taller (LiDAR). Dropped ones: red in the overlays,
  `reports/grass/pipeline/crown-edges.json`.
Runtime: `src/world/grass/` (format.js documents the files).
