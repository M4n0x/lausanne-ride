# Load-time benchmark

2026-12-22T17:31:38.402Z · Chromium 161.0.8219.4 · GPU (ANGLE Metal) · cold cache, fresh context per run · median of 3 runs · **CPU throttled ×4**
Build: `/tmp/perf-dist` · served by tools/static-server.mjs (GitHub Pages-like: gzip text only, no-store)

## Headline (median)

| metric | 25mbit |
|---|---:|
| loading screen painted (FCP) | 0.32 s |
| `__game.ready` | 5.36 s |
| **first flyover frame** (goal < 20 s) | **6.01 s** |
| visually complete (requests of first 10 s of flyover done) | 15.47 s |
| last byte before ready → ready (main-thread tail) | 0.03 s |
| transferred before ready | 14.13 MB (191 req) |
| transferred total (to visually complete) | 18.51 MB |
| decoded total (HTTP) / after app gunzip | 22.65 / 30.92 MB |
| long tasks before ready (count / ms) | 4 / 291 ms |
| long tasks in flyover window (count / ms) | 0 / 0 ms |
| flyover frame interval median / p95 / max | 16.7 / 19.1 / 640.9 ms |
| frames > 50 ms in flyover window | 2 |
| render() CPU median / p95 | 3.3 / 4.3 ms |
| JS heap at ready / after window | 221.8 / 163.5 MB |
| draw calls / triangles at t=0 flyover frame | 288 / 1.75 M |

Per-run values (ready / first frame / visually complete):

- 25mbit: 5.35 s / 5.99 s / 16.06 s · 5.36 s / 6.01 s / 15.42 s · 5.40 s / 6.04 s / 15.47 s

## Waterfall — 25mbit (25 Mbit/s down / 5 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 1320, ready 5179

- layers: buildings 3446, terrain 3168, horizon 2471, roads 2026, water 1024, landmarks 626, props 601, trees 424, docks 346, audio 246, sky 243
- colliders: props 1519, buildings 853, trees 617, docks 612, roads 435

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/terrain/height.bin | 318.1 | 366 | 1566.1 | 3750 | 3750 |  |  | pre-ready |
| data/buildings/buildings.bin.gz | 1686.3 | 1830.9 | 4883.4 | 3313 | 3313 | 3904 |  | pre-ready |
| data/horizon/ring.webp | 1841.7 | 3022.9 | 4055.9 | 1045 | 1045 |  |  | pre-ready |
| data/roads/areas.bin.gz | 1690.8 | 1831.6 | 2899.9 | 763 | 763 | 2108 |  | pre-ready |
| data/imagery/overview.webp | 5279.5 | 5330.3 | 5568.3 | 739 | 739 |  |  |  |
| data/horizon/buildings.bin.gz | 4818 | 4859.7 | 5085.4 | 660 | 660 | 1022 |  | pre-ready |
| data/horizon/far.webp | 4059.7 | 4473.3 | 4816.7 | 509 | 508 |  |  | pre-ready |
| data/roads/roads.json | 1690.8 | 1832 | 2386.4 | 359 | 1966 |  | gzip | pre-ready |
| data/roads/roads.json | 2244.1 | 2577.9 | 3004.2 | 359 | 1966 |  | gzip | pre-ready |
| data/horizon/far.bin.gz | 4059.6 | 4145.9 | 4379.4 | 292 | 292 | 379 |  | pre-ready |
| data/buildings/footprints.bin.gz | 1735.8 | 1949.1 | 2385.4 | 265 | 265 | 315 |  | pre-ready |
| data/horizon/ring.bin.gz | 1841.3 | 2285.2 | 2608.2 | 230 | 229 | 303 |  | pre-ready |
| data/imagery/high/3_6.webp | 9623 | 9674.3 | 9740 | 206 | 206 |  |  |  |
| data/imagery/high/3_3.webp | 15306.8 | 15355.5 | 15420.4 | 203 | 203 |  |  |  |
| data/imagery/high/4_5.webp | 10923.2 | 10973.1 | 11035.1 | 195 | 194 |  |  |  |
| data/imagery/high/4_6.webp | 10141.6 | 10191.1 | 10252.1 | 192 | 192 |  |  |  |
| data/imagery/high/2_6.webp | 9889.8 | 9938.2 | 9998.7 | 190 | 190 |  |  |  |
| data/imagery/high/3_8.webp | 7306.7 | 7356.7 | 7417.3 | 190 | 190 |  |  |  |
| data/imagery/high/3_5.webp | 10658.2 | 10708.2 | 10768.7 | 189 | 189 |  |  |  |
| data/imagery/high/2_8.webp | 7040.7 | 7090.9 | 7150.4 | 187 | 186 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/high/3_3.webp | 15306.8 | 15355.5 | 15420.4 | 203 | 203 |  |  |  |
| data/imagery/high/2_4.webp | 14525.4 | 14575 | 14633.2 | 183 | 182 |  |  |  |
| data/imagery/high/4_4.webp | 14275.7 | 14323.5 | 14375.4 | 163 | 163 |  |  |  |
| data/imagery/high/3_4.webp | 11956.6 | 12005.6 | 12059.8 | 170 | 170 |  |  |  |
| data/imagery/high/4_10.webp | 11706.5 | 11754.6 | 11756 | 5 | 5 |  |  |  |
| data/imagery/high/1_8.webp | 11440.7 | 11490.6 | 11545.8 | 173 | 172 |  |  |  |
| data/imagery/high/2_5.webp | 11174.7 | 11223.2 | 11282.8 | 187 | 186 |  |  |  |
| data/imagery/high/4_5.webp | 10923.2 | 10973.1 | 11035.1 | 195 | 194 |  |  |  |
| data/imagery/high/3_5.webp | 10658.2 | 10708.2 | 10768.7 | 189 | 189 |  |  |  |
| data/imagery/high/1_10.webp | 10406.7 | 10456.6 | 10458.1 | 5 | 5 |  |  |  |
| data/imagery/high/4_6.webp | 10141.6 | 10191.1 | 10252.1 | 192 | 192 |  |  |  |
| data/imagery/high/2_6.webp | 9889.8 | 9938.2 | 9998.7 | 190 | 190 |  |  |  |
| data/imagery/high/3_6.webp | 9623 | 9674.3 | 9740 | 206 | 206 |  |  |  |
| data/imagery/high/3_11.webp | 9373.3 | 9423.6 | 9425.1 | 5 | 5 |  |  |  |
| data/imagery/high/2_11.webp | 9108.4 | 9156.7 | 9158.3 | 5 | 5 |  |  |  |
| data/imagery/high/4_7.webp | 8842 | 8891.3 | 8948.4 | 180 | 180 |  |  |  |
| data/imagery/high/2_7.webp | 8591.8 | 8640.3 | 8696.5 | 176 | 176 |  |  |  |
| data/imagery/high/3_7.webp | 8340 | 8383.6 | 8442.1 | 184 | 184 |  |  |  |
| data/imagery/high/4_8.webp | 8091.4 | 8141.7 | 8200.2 | 183 | 183 |  |  |  |
| data/imagery/high/4_9.webp | 7823.4 | 7872.7 | 7891.1 | 58 | 58 |  |  |  |

### Requests gating ready (last to finish before ready at 5359 ms)

Network for the ready path ends at 5334 ms; the remaining 25 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| assets/flyover-BvBzo9dd.js | 5279.6 | 5330.7 | 5333.5 | 5 | 10 |  | gzip | pre-ready |
| assets/hud-BV-z2T0c.js | 5218.4 | 5268.4 | 5272.7 | 10 | 23 |  | gzip | pre-ready |
| assets/hud-C9IKAn8_.css | 5219.1 | 5268.8 | 5270.7 | 4 | 13 |  | gzip | pre-ready |
| assets/camera-rig-D2a3CkW9.js | 5136.4 | 5185.7 | 5186.3 | 3 | 5 |  | gzip | pre-ready |
| assets/bike-model-CzRoP3qz.js | 5084.6 | 5132.9 | 5134.9 | 6 | 16 |  | gzip | pre-ready |
| data/horizon/buildings.bin.gz | 4818 | 4859.7 | 5085.4 | 660 | 660 | 1022 |  | pre-ready |
| assets/bike-DxW2boNf.js | 5037.5 | 5079.1 | 5083.1 | 7 | 17 |  | gzip | pre-ready |
| data/buildings/buildings.bin.gz | 1686.3 | 1830.9 | 4883.4 | 3313 | 3313 | 3904 |  | pre-ready |
| data/horizon/far.webp | 4059.7 | 4473.3 | 4816.7 | 509 | 508 |  |  | pre-ready |
| data/water/ring.bin.gz | 4641.4 | 4682.7 | 4691.5 | 10 | 10 | 1051 |  | pre-ready |
| data/water/mask.bin.gz | 4554.4 | 4595.7 | 4636.3 | 43 | 43 | 1875 |  | pre-ready |
| data/water/meta.json | 4511.3 | 4552.7 | 4552.8 | 1 | 1 |  | gzip | pre-ready |

### Duplicate fetches before ready

`data/water/meta.json` ×2 · `data/roads/roads.json` ×2 · `data/roads/bridges.json` ×2 · `data/trees/trees.bin.gz` ×2 · `data/docks/docks.json` ×2 · `data/props/props.json` ×2 · `data/water/mask.bin.gz` ×2 · `data/water/ring.bin.gz` ×2 — 0.55 MB wire wasted

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/terrain | 2 (2) | 3.75 | 3.75 | 3.75 | 267 | 1566 |
| data/imagery/high | 28 (0) | 3.64 | 3.64 | 3.64 | 6016 | 15420 |
| data/buildings | 2 (2) | 3.58 | 3.58 | 4.22 | 1686 | 4883 |
| data/horizon | 6 (6) | 2.74 | 2.74 | 3.26 | 1652 | 5085 |
| data/imagery/low | 120 (120) | 1.88 | 1.86 | 1.86 | 1844 | 4467 |
| data/roads | 6 (6) | 1.53 | 4.86 | 6.21 | 1691 | 3004 |
| data/imagery/overview.webp | 1 (0) | 0.74 | 0.74 | 0.74 | 5280 | 5568 |
| assets (js/css) | 40 (40) | 0.32 | 1.03 | 1.03 | 55 | 5334 |
| data/trees | 2 (2) | 0.14 | 0.14 | 0.16 | 1695 | 2161 |
| data/water | 6 (6) | 0.11 | 0.11 | 5.85 | 1649 | 4692 |
| data/props | 2 (2) | 0.08 | 0.19 | 0.19 | 1738 | 2243 |
| data/docks | 2 (2) | 0.00 | 0.01 | 0.01 | 1735 | 2137 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 1784 | 2207 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 49 |
| data/imagery/manifest.json | 1 (1) | 0.00 | 0.00 | 0.00 | 1655 | 1831 |

### Longest main-thread tasks (> 50 ms)

649 ms @ 5360 · 100 ms @ 2092 · 81 ms @ 3029 · 62 ms @ 4695 · 57 ms @ 3447

## Size audit (files in the build)

| file | on disk | raw | gzip -9 | brotli 11 |
|---|---:|---:|---:|---:|
| data/terrain/height.bin | 3.75 | 3.75 | 2.41 | 1.78 |
| data/roads/roads.json | 1.97 | 1.97 | 0.35 | 0.28 |
| data/roads/areas.bin.gz | 0.76 | 2.11 | 0.84 | 0.53 |
| data/buildings/buildings.bin.gz | 3.31 | 3.90 | 3.31 | 3.03 |
| data/buildings/footprints.bin.gz | 0.26 | 0.31 | 0.27 | 0.24 |
| data/horizon/ring.webp | 1.04 | 1.04 | 1.04 | 1.04 |
| data/horizon/far.webp | 0.51 | 0.51 | 0.51 | 0.51 |
| data/horizon/buildings.bin.gz | 0.66 | 1.02 | 0.66 | 0.45 |
| data/horizon/far.bin.gz | 0.29 | 0.38 | 0.29 | 0.27 |
| data/horizon/ring.bin.gz | 0.23 | 0.30 | 0.23 | 0.22 |
| data/imagery/overview.webp | 0.74 | 0.74 | 0.74 | 0.74 |
| data/props/props.json | 0.09 | 0.09 | 0.04 | 0.03 |
| data/roads/bridges.json | 0.08 | 0.08 | 0.02 | 0.01 |
| imagery/low (120 files) | 1.86 | | | |
| imagery/high (120 files, streamed) | 18.34 | | | |

<!-- OPPORTUNITIES -->
