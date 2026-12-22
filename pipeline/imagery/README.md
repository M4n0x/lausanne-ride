# Imagery pipeline (SWISSIMAGE → chunk textures)

Source: swisstopo SWISSIMAGE via the geo.admin.ch WMTS, LV95 tile matrix set `2056_28`, level 27
(0.25 m/px, 256 px tiles = 64 m; origin/resolution read from the capabilities). © swisstopo.

Run from the project root:

```sh
# 1. download tiles (≈2 000 tiles, ≈38 MB, cached in data-raw/swissimage/27/<col>/<row>.jpeg;
#    re-runs skip cached tiles; ≤ 6 concurrent requests, UA ca-monte-build/0.1, retries with backoff)
.venv/bin/python -I pipeline/imagery/fetch_swissimage.py            # --level 27 --margin 40

# 2. bake textures + atlases + overview + alignment proof (~20 s)
.venv/bin/python -I pipeline/imagery/bake_imagery.py                # --format webp --hi-q 80 --lo-q 80
#    only the low-res atlases (+ manifest.lowAtlas), from the same source pixels (~3 s):
.venv/bin/python -I pipeline/imagery/bake_imagery.py --atlas-only
```

Outputs in `public/data/imagery/`:

| file | content |
|---|---|
| `low-atlas/<k>.webp` | the low-res tiles packed 10 × 3 per image (2560 × 768, 4 files, ≈1.84 MB): what the game loads |
| `low/<cx>_<cz>.webp` | 256 px per chunk (≈1 m/px), per-tile fallback if the atlases are missing (≈1.9 MB total) |
| `high/<cx>_<cz>.webp` | 1024 px per chunk (≈0.25 m/px), streamed (≈18 MB total) |
| `overview.webp` + `overview.json` | 1600 × 1920 px of the core area x∈[−1250,1250], z∈[−1500,1500] |
| `manifest.json` | grid, margin, paths, byte counts (read by `src/world/imagery/service.js`) |

Each chunk image covers `geo.chunkBounds(cx, cz)` expanded by **4 m** on every side
(258 m square); row 0 = north (rect.z0), column 0 = west (rect.x0). Resampling is Lanczos with
pixel-edge alignment. Grading (ARCHITECTURE §9): saturation −18 %, contrast −12 %, slight warm
shift — see `grade()` in `bake_imagery.py`.

`reports/imagery/alignment.png` = low-res mosaic blended 50/50 with `data-raw/terrain_preview.png`.

## Loading (src/world/imagery/service.js)

- Boot: the low-res textures are first cropped from `overview.webp` (0.74 MB, 1.56 m/px; the minimap
  reuses the same bytes through a blob: URL), so the 1.84 MB of atlases are off the ready path.
- After the first rendered frame the four atlases replace them (1 m/px, cropped per chunk with
  `createImageBitmap`, off the main thread, ≤ 8 texture swaps per frame).
- Flyover: high-res files are prefetched along `ctx.flyover.path` (same distance rule as the live plan,
  3 s focus lead), 4 requests in parallel, ordered by when they are needed; compressed files stay in a
  96-entry blob cache. Until the horizon's ring texture + blocks are in (≤ 4 s) only the next 4 s of the
  path are prefetched.
