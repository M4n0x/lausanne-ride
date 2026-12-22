# Imagery pipeline (SWISSIMAGE → chunk textures)

Source: swisstopo SWISSIMAGE via the geo.admin.ch WMTS, LV95 tile matrix set `2056_28`, level 27
(0.25 m/px, 256 px tiles = 64 m; origin/resolution read from the capabilities). © swisstopo.

Run from the project root:

```sh
# 1. download tiles (≈2 000 tiles, ≈38 MB, cached in data-raw/swissimage/27/<col>/<row>.jpeg;
#    re-runs skip cached tiles; ≤ 6 concurrent requests, UA ca-monte-build/0.1, retries with backoff)
.venv/bin/python -I pipeline/imagery/fetch_swissimage.py            # --level 27 --margin 40

# 2. bake textures + overview + alignment proof (~20 s)
.venv/bin/python -I pipeline/imagery/bake_imagery.py                # --format webp --hi-q 80 --lo-q 80
```

Outputs in `public/data/imagery/`:

| file | content |
|---|---|
| `low/<cx>_<cz>.webp` | 256 px per chunk (≈1 m/px), loaded at start (≈1.9 MB total) |
| `high/<cx>_<cz>.webp` | 1024 px per chunk (≈0.25 m/px), streamed (≈18 MB total) |
| `overview.webp` + `overview.json` | 1600 × 1920 px of the core area x∈[−1250,1250], z∈[−1500,1500] |
| `manifest.json` | grid, margin, paths, byte counts (read by `src/world/imagery/service.js`) |

Each chunk image covers `geo.chunkBounds(cx, cz)` expanded by **4 m** on every side
(258 m square); row 0 = north (rect.z0), column 0 = west (rect.x0). Resampling is Lanczos with
pixel-edge alignment. Grading (ARCHITECTURE §9): saturation −18 %, contrast −12 %, slight warm
shift — see `grade()` in `bake_imagery.py`.

`reports/imagery/alignment.png` = low-res mosaic blended 50/50 with `data-raw/terrain_preview.png`.
