# Load-time benchmark

2026-12-22T17:28:31.435Z · Chromium 161.0.8219.4 · GPU (ANGLE Metal) · cold cache, fresh context per run · median of 3 runs
Build: `/tmp/perf-dist` · served by tools/static-server.mjs (GitHub Pages-like: gzip text only, no-store)

> **Verdict: the < 20 s goal is already met on this machine.** Median first flyover frame: **5.5 s @ 25 Mbit/s**, **12.2 s @ 10 Mbit/s**, 0.7 s unthrottled; 6.0 s @ 25 Mbit/s with the CPU throttled ×4 (`cpu4x/latest.md`).
> Loading is **network-bound**: 14.1 MB goes over the wire before `ready`. At 25 Mbit/s (3.1 MB/s) that alone is ≥ 4.5 s of the 5.2 s. Network for the ready path ends ≤ 10 ms before `ready`, so main-thread parse/build is hidden behind downloads on this Mac. The next wave should cut **bytes on the ready path** and **serial steps**. Rule of thumb: **1 MB less on the ready path ≈ −0.32 s @ 25 Mbit, −0.8 s @ 10 Mbit.**
> "Visually complete" is ≈ first frame + 10.0 s in every profile, because the flyover streams high-res imagery continuously (1 tile in flight, re-planned every 0.25 s), so this metric tracks streaming pacing more than bandwidth.
> Caveats: headless Chromium on an Apple-silicon Mac with ANGLE Metal; CDP throttling on localhost (no CDN TTFB or TLS); other agents were using the GPU at the same time. Runs were tight (±0.2 s).

Jump to: [Top 5 opportunities](#top-5-opportunities-estimated-savings-on-time-to-first-flyover-frame) · [How to run](#how-to-run)

## Headline (median)

| metric | 25mbit | 10mbit | fast |
|---|---:|---:|---:|
| loading screen painted (FCP) | 0.27 s | 0.36 s | 0.06 s |
| `__game.ready` | 5.24 s | 11.90 s | 0.41 s |
| **first flyover frame** (goal < 20 s) | **5.54 s** | **12.18 s** | **0.69 s** |
| visually complete (requests of first 10 s of flyover done) | 15.54 s | 22.35 s | 10.54 s |
| last byte before ready → ready (main-thread tail) | 0.01 s | 0.01 s | 0.04 s |
| transferred before ready | 14.13 MB (191 req) | 14.13 MB (191 req) | 14.87 MB (192 req) |
| transferred total (to visually complete) | 18.71 MB | 18.69 MB | 18.71 MB |
| decoded total (HTTP) / after app gunzip | 22.85 / 31.12 MB | 22.83 / 31.11 MB | 22.85 / 31.12 MB |
| long tasks before ready (count / ms) | 0 / 0 ms | 0 / 0 ms | 1 / 279 ms |
| long tasks in flyover window (count / ms) | 0 / 0 ms | 0 / 0 ms | 0 / 0 ms |
| flyover frame interval median / p95 / max | 16.6 / 18.5 / 286.8 ms | 16.7 / 17.5 / 277.4 ms | 16.6 / 18.4 / 275.5 ms |
| frames > 50 ms in flyover window | 1 | 2 | 1 |
| render() CPU median / p95 | 1.3 / 2.8 ms | 1.3 / 2.9 ms | 1.3 / 2.9 ms |
| JS heap at ready / after window | 151.6 / 173.5 MB | 151.6 / 167.4 MB | 182.4 / 160 MB |
| draw calls / triangles at t=0 flyover frame | 288 / 1.86 M | 288 / 1.86 M | 288 / 1.86 M |

Per-run values (ready / first frame / visually complete):

- 25mbit: 5.22 s / 5.53 s / 15.63 s · 5.24 s / 5.54 s / 15.54 s · 5.25 s / 5.54 s / 15.52 s
- 10mbit: 12.19 s / 12.48 s / 22.64 s · 11.88 s / 12.17 s / 22.27 s · 11.90 s / 12.18 s / 22.35 s
- fast: 0.41 s / 0.68 s / 10.59 s · 0.42 s / 0.71 s / 9.97 s · 0.41 s / 0.69 s / 10.54 s

## Waterfall — 25mbit (25 Mbit/s down / 5 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 1313, ready 5072

- layers: buildings 3419, terrain 3036, horizon 2550, roads 1509, water 1041, landmarks 623, props 494, docks 354, trees 350, sky 228, audio 227
- colliders: props 1472, buildings 827, trees 579, docks 497, roads 420

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/terrain/height.bin | 279.9 | 330.9 | 1530.9 | 3750 | 3750 |  |  | pre-ready |
| data/buildings/buildings.bin.gz | 1649.2 | 1797.6 | 4916.3 | 3313 | 3313 | 3904 |  | pre-ready |
| data/horizon/ring.webp | 1797.4 | 3016.4 | 4093.5 | 1045 | 1045 |  |  | pre-ready |
| data/roads/areas.bin.gz | 1655 | 1798.5 | 2880.6 | 763 | 763 | 2108 |  | pre-ready |
| data/imagery/overview.webp | 5178.9 | 5227.1 | 5500.4 | 739 | 739 |  |  |  |
| data/horizon/buildings.bin.gz | 4719 | 4760.3 | 5052.9 | 660 | 660 | 1022 |  | pre-ready |
| data/horizon/far.webp | 4095.2 | 4365.3 | 4718.5 | 509 | 508 |  |  | pre-ready |
| data/roads/roads.json | 1655.1 | 1838.5 | 2402 | 359 | 1966 |  | gzip | pre-ready |
| data/roads/roads.json | 2155.4 | 2541.7 | 2986.2 | 359 | 1966 |  | gzip | pre-ready |
| data/horizon/far.bin.gz | 4095.1 | 4188.1 | 4395 | 292 | 292 | 379 |  | pre-ready |
| data/buildings/footprints.bin.gz | 1700.4 | 1915.8 | 2357.8 | 265 | 265 | 315 |  | pre-ready |
| data/horizon/ring.bin.gz | 1797.4 | 2211.4 | 2555.7 | 230 | 229 | 303 |  | pre-ready |
| data/imagery/high/3_6.webp | 9013.6 | 9063 | 9129.3 | 206 | 206 |  |  |  |
| data/imagery/high/3_3.webp | 14914.1 | 14963 | 15027.9 | 203 | 203 |  |  |  |
| data/imagery/high/5_6.webp | 11329.6 | 11379.8 | 11442.4 | 196 | 195 |  |  |  |
| data/imagery/high/4_5.webp | 10330.1 | 10379.1 | 10441.6 | 195 | 194 |  |  |  |
| data/imagery/high/4_6.webp | 9529 | 9577.5 | 9638.5 | 192 | 192 |  |  |  |
| data/imagery/high/2_6.webp | 9280.1 | 9330.4 | 9390.9 | 190 | 190 |  |  |  |
| data/imagery/high/3_8.webp | 6712.2 | 6760.8 | 6821.4 | 190 | 190 |  |  |  |
| data/imagery/high/3_5.webp | 10063.7 | 10113.3 | 10174.3 | 189 | 189 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/high/4_3.webp | 15430.9 | 15481.4 | 15539.7 | 182 | 182 |  |  |  |
| data/imagery/high/3_3.webp | 14914.1 | 14963 | 15027.9 | 203 | 203 |  |  |  |
| data/imagery/high/4_4.webp | 14146.6 | 14196.5 | 14248.5 | 163 | 163 |  |  |  |
| data/imagery/high/3_4.webp | 13879.8 | 13931.2 | 13985.4 | 170 | 170 |  |  |  |
| data/imagery/high/5_6.webp | 11329.6 | 11379.8 | 11442.4 | 196 | 195 |  |  |  |
| data/imagery/high/4_10.webp | 11080 | 11130.4 | 11131.9 | 5 | 5 |  |  |  |
| data/imagery/high/1_8.webp | 10829 | 10878.8 | 10934.5 | 173 | 172 |  |  |  |
| data/imagery/high/2_5.webp | 10579.2 | 10629.2 | 10688.8 | 187 | 186 |  |  |  |
| data/imagery/high/4_5.webp | 10330.1 | 10379.1 | 10441.6 | 195 | 194 |  |  |  |
| data/imagery/high/3_5.webp | 10063.7 | 10113.3 | 10174.3 | 189 | 189 |  |  |  |
| data/imagery/high/1_10.webp | 9796.8 | 9846.7 | 9848.4 | 5 | 5 |  |  |  |
| data/imagery/high/4_6.webp | 9529 | 9577.5 | 9638.5 | 192 | 192 |  |  |  |
| data/imagery/high/2_6.webp | 9280.1 | 9330.4 | 9390.9 | 190 | 190 |  |  |  |
| data/imagery/high/3_6.webp | 9013.6 | 9063 | 9129.3 | 206 | 206 |  |  |  |
| data/imagery/high/3_11.webp | 8746.7 | 8797.1 | 8798.5 | 5 | 5 |  |  |  |
| data/imagery/high/4_7.webp | 8496.8 | 8547 | 8604.6 | 180 | 180 |  |  |  |
| data/imagery/high/2_11.webp | 8246.8 | 8296.3 | 8298.3 | 5 | 5 |  |  |  |
| data/imagery/high/2_7.webp | 7996.4 | 8046.8 | 8103 | 176 | 176 |  |  |  |
| data/imagery/high/3_7.webp | 7730.2 | 7779.8 | 7838.5 | 184 | 184 |  |  |  |
| data/imagery/high/4_8.webp | 7479.7 | 7530.3 | 7589.4 | 183 | 183 |  |  |  |

### Requests gating ready (last to finish before ready at 5241 ms)

Network for the ready path ends at 5231 ms; the remaining 10 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| assets/flyover-BvBzo9dd.js | 5179 | 5227.9 | 5230.7 | 5 | 10 |  | gzip | pre-ready |
| assets/hud-BV-z2T0c.js | 5123.2 | 5173.6 | 5177.4 | 10 | 23 |  | gzip | pre-ready |
| assets/hud-C9IKAn8_.css | 5123.3 | 5173 | 5175 | 4 | 13 |  | gzip | pre-ready |
| assets/camera-rig-D2a3CkW9.js | 5065.2 | 5113.4 | 5114.2 | 3 | 5 |  | gzip | pre-ready |
| assets/bike-model-CzRoP3qz.js | 5010.4 | 5051.6 | 5054.5 | 6 | 16 |  | gzip | pre-ready |
| data/horizon/buildings.bin.gz | 4719 | 4760.3 | 5052.9 | 660 | 660 | 1022 |  | pre-ready |
| assets/bike-DxW2boNf.js | 4964.9 | 5006.1 | 5009.9 | 7 | 17 |  | gzip | pre-ready |
| data/buildings/buildings.bin.gz | 1649.2 | 1797.6 | 4916.3 | 3313 | 3313 | 3904 |  | pre-ready |
| data/horizon/far.webp | 4095.2 | 4365.3 | 4718.5 | 509 | 508 |  |  | pre-ready |
| data/water/ring.bin.gz | 4507.8 | 4549 | 4557.7 | 10 | 10 | 1051 |  | pre-ready |
| data/water/mask.bin.gz | 4424.7 | 4466 | 4506.4 | 43 | 43 | 1875 |  | pre-ready |
| data/water/meta.json | 4382.5 | 4424.2 | 4424.3 | 1 | 1 |  | gzip | pre-ready |

### Duplicate fetches before ready

`data/water/meta.json` ×2 · `data/trees/trees.bin.gz` ×2 · `data/roads/roads.json` ×2 · `data/roads/bridges.json` ×2 · `data/docks/docks.json` ×2 · `data/props/props.json` ×2 · `data/water/mask.bin.gz` ×2 · `data/water/ring.bin.gz` ×2 — 0.55 MB wire wasted

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 28 (0) | 3.84 | 3.83 | 3.83 | 5246 | 15540 |
| data/terrain | 2 (2) | 3.75 | 3.75 | 3.75 | 232 | 1531 |
| data/buildings | 2 (2) | 3.58 | 3.58 | 4.22 | 1649 | 4916 |
| data/horizon | 6 (6) | 2.74 | 2.74 | 3.26 | 1608 | 5053 |
| data/imagery/low | 120 (120) | 1.88 | 1.86 | 1.86 | 1798 | 4363 |
| data/roads | 6 (6) | 1.53 | 4.86 | 6.21 | 1655 | 2986 |
| data/imagery/overview.webp | 1 (0) | 0.74 | 0.74 | 0.74 | 5179 | 5500 |
| assets (js/css) | 40 (40) | 0.32 | 1.03 | 1.03 | 51 | 5231 |
| data/trees | 2 (2) | 0.14 | 0.14 | 0.16 | 1654 | 2124 |
| data/water | 6 (6) | 0.11 | 0.11 | 5.85 | 1606 | 4558 |
| data/props | 2 (2) | 0.08 | 0.19 | 0.19 | 1702 | 2155 |
| data/docks | 2 (2) | 0.00 | 0.01 | 0.01 | 1700 | 2043 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 1751 | 2169 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 49 |
| data/imagery/manifest.json | 1 (1) | 0.00 | 0.00 | 0.00 | 1610 | 1797 |

### Longest main-thread tasks (> 50 ms)

293 ms @ 5245


## Waterfall — 10mbit (10 Mbit/s down / 2 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 3105, ready 11627

- layers: buildings 8158, horizon 6470, terrain 5051, roads 3518, water 1985, landmarks 1012, props 793, trees 607, docks 359, sky 239, audio 239
- colliders: props 3304, buildings 1602, trees 958, docks 810, roads 534

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/terrain/height.bin | 397.1 | 445.8 | 3446.2 | 3750 | 3750 |  |  | pre-ready |
| data/buildings/buildings.bin.gz | 3553.8 | 3706.3 | 11558.2 | 3313 | 3313 | 3904 |  | pre-ready |
| data/horizon/ring.webp | 3702.1 | 8206.5 | 9921.3 | 1045 | 1045 |  |  | pre-ready |
| data/roads/areas.bin.gz | 3571 | 3707.9 | 6820.5 | 763 | 763 | 2108 |  | pre-ready |
| data/imagery/overview.webp | 11836 | 11884.7 | 12663.4 | 739 | 739 |  |  |  |
| data/horizon/buildings.bin.gz | 11015.8 | 11057.8 | 11862.9 | 660 | 660 | 1022 |  | pre-ready |
| data/horizon/far.webp | 9923.9 | 9968 | 11014.7 | 509 | 508 |  |  | pre-ready |
| data/roads/roads.json | 3571.1 | 3712.5 | 5267.9 | 359 | 1966 |  | gzip | pre-ready |
| data/roads/roads.json | 4486.2 | 5321.7 | 6719.7 | 359 | 1966 |  | gzip | pre-ready |
| data/horizon/far.bin.gz | 9923.7 | 9965.6 | 10664.2 | 292 | 292 | 379 |  | pre-ready |
| data/buildings/footprints.bin.gz | 3617.3 | 3851.6 | 5032.2 | 265 | 265 | 315 |  | pre-ready |
| data/horizon/ring.bin.gz | 3702.1 | 4532.1 | 5533 | 230 | 229 | 303 |  | pre-ready |
| data/imagery/high/3_6.webp | 15747.8 | 15797.9 | 15962.2 | 206 | 206 |  |  |  |
| data/imagery/high/3_3.webp | 21398.4 | 21449.6 | 21611.8 | 203 | 203 |  |  |  |
| data/imagery/high/4_5.webp | 17282.6 | 17333.5 | 17488.5 | 195 | 194 |  |  |  |
| data/imagery/high/4_6.webp | 16265.9 | 16317.3 | 16469.8 | 192 | 192 |  |  |  |
| data/imagery/high/2_6.webp | 15999.3 | 16051 | 16202.1 | 190 | 190 |  |  |  |
| data/imagery/high/3_8.webp | 13716 | 13767.2 | 13918.6 | 190 | 190 |  |  |  |
| data/imagery/high/3_5.webp | 17032.6 | 17084.1 | 17235.4 | 189 | 189 |  |  |  |
| data/imagery/high/2_8.webp | 13466.4 | 13517.8 | 13666.3 | 187 | 186 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/high/4_3.webp | 22150.7 | 22201 | 22346.2 | 182 | 182 |  |  |  |
| data/imagery/high/3_3.webp | 21398.4 | 21449.6 | 21611.8 | 203 | 203 |  |  |  |
| data/imagery/high/2_4.webp | 20898.1 | 20949.5 | 21094.6 | 183 | 182 |  |  |  |
| data/imagery/high/4_4.webp | 20633.3 | 20684.1 | 20813.9 | 163 | 163 |  |  |  |
| data/imagery/high/3_4.webp | 18315.5 | 18366.7 | 18502.6 | 170 | 170 |  |  |  |
| data/imagery/high/4_10.webp | 18063.9 | 18112.5 | 18116.2 | 5 | 5 |  |  |  |
| data/imagery/high/1_8.webp | 17797.8 | 17848.3 | 17986.5 | 173 | 172 |  |  |  |
| data/imagery/high/2_5.webp | 17532.4 | 17580.6 | 17729.8 | 187 | 186 |  |  |  |
| data/imagery/high/4_5.webp | 17282.6 | 17333.5 | 17488.5 | 195 | 194 |  |  |  |
| data/imagery/high/3_5.webp | 17032.6 | 17084.1 | 17235.4 | 189 | 189 |  |  |  |
| data/imagery/high/1_9.webp | 16782.4 | 16834.7 | 16917.4 | 104 | 104 |  |  |  |
| data/imagery/high/1_10.webp | 16515.9 | 16566.6 | 16570.6 | 5 | 5 |  |  |  |
| data/imagery/high/4_6.webp | 16265.9 | 16317.3 | 16469.8 | 192 | 192 |  |  |  |
| data/imagery/high/2_6.webp | 15999.3 | 16051 | 16202.1 | 190 | 190 |  |  |  |
| data/imagery/high/3_6.webp | 15747.8 | 15797.9 | 15962.2 | 206 | 206 |  |  |  |
| data/imagery/high/3_11.webp | 15482.6 | 15533.5 | 15537.4 | 5 | 5 |  |  |  |
| data/imagery/high/2_11.webp | 15232 | 15282.6 | 15286.6 | 5 | 5 |  |  |  |
| data/imagery/high/4_7.webp | 14982 | 15032 | 15175.1 | 180 | 180 |  |  |  |
| data/imagery/high/2_7.webp | 14732.6 | 14783.5 | 14924.2 | 176 | 176 |  |  |  |
| data/imagery/high/3_7.webp | 14464.3 | 14512.5 | 14658.9 | 184 | 184 |  |  |  |

### Requests gating ready (last to finish before ready at 11902 ms)

Network for the ready path ends at 11893 ms; the remaining 9 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| assets/flyover-BvBzo9dd.js | 11836.1 | 11885.7 | 11893 | 5 | 10 |  | gzip | pre-ready |
| data/horizon/buildings.bin.gz | 11015.8 | 11057.8 | 11862.9 | 660 | 660 | 1022 |  | pre-ready |
| assets/hud-BV-z2T0c.js | 11774.5 | 11817.4 | 11834.2 | 10 | 23 |  | gzip | pre-ready |
| assets/hud-C9IKAn8_.css | 11774.6 | 11816.1 | 11823.4 | 4 | 13 |  | gzip | pre-ready |
| assets/camera-rig-D2a3CkW9.js | 11716.9 | 11759.7 | 11762.1 | 3 | 5 |  | gzip | pre-ready |
| assets/bike-model-CzRoP3qz.js | 11664.4 | 11707.1 | 11716.3 | 6 | 16 |  | gzip | pre-ready |
| assets/bike-DxW2boNf.js | 11611.9 | 11654.3 | 11663.8 | 7 | 17 |  | gzip | pre-ready |
| data/buildings/buildings.bin.gz | 3553.8 | 3706.3 | 11558.2 | 3313 | 3313 | 3904 |  | pre-ready |
| data/horizon/far.webp | 9923.9 | 9968 | 11014.7 | 509 | 508 |  |  | pre-ready |
| data/horizon/far.bin.gz | 9923.7 | 9965.6 | 10664.2 | 292 | 292 | 379 |  | pre-ready |
| data/horizon/ring.webp | 3702.1 | 8206.5 | 9921.3 | 1045 | 1045 |  |  | pre-ready |
| data/water/ring.bin.gz | 8408.9 | 8452.4 | 8474.2 | 10 | 10 | 1051 |  | pre-ready |

### Duplicate fetches before ready

`data/water/meta.json` ×2 · `data/roads/roads.json` ×2 · `data/roads/bridges.json` ×2 · `data/trees/trees.bin.gz` ×2 · `data/docks/docks.json` ×2 · `data/props/props.json` ×2 · `data/water/mask.bin.gz` ×2 · `data/water/ring.bin.gz` ×2 — 0.55 MB wire wasted

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 29 (0) | 3.82 | 3.82 | 3.82 | 12186 | 22346 |
| data/terrain | 2 (2) | 3.75 | 3.75 | 3.75 | 348 | 3446 |
| data/buildings | 2 (2) | 3.58 | 3.58 | 4.22 | 3554 | 11558 |
| data/horizon | 6 (6) | 2.74 | 2.74 | 3.26 | 3529 | 11863 |
| data/imagery/low | 120 (120) | 1.88 | 1.86 | 1.86 | 3704 | 8204 |
| data/roads | 6 (6) | 1.53 | 4.86 | 6.21 | 3571 | 6821 |
| data/imagery/overview.webp | 1 (0) | 0.74 | 0.74 | 0.74 | 11836 | 12663 |
| assets (js/css) | 40 (40) | 0.32 | 1.03 | 1.03 | 52 | 11893 |
| data/trees | 2 (2) | 0.14 | 0.14 | 0.16 | 3573 | 4410 |
| data/water | 6 (6) | 0.11 | 0.11 | 5.85 | 3525 | 8474 |
| data/props | 2 (2) | 0.08 | 0.19 | 0.19 | 3621 | 4486 |
| data/docks | 2 (2) | 0.00 | 0.01 | 0.01 | 3602 | 4263 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 3666 | 4464 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 50 |
| data/imagery/manifest.json | 1 (1) | 0.00 | 0.00 | 0.00 | 3532 | 3703 |

### Longest main-thread tasks (> 50 ms)

282 ms @ 11902


## Waterfall — fast (unthrottled (localhost)), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 7, ready 398

- layers: terrain 333, roads 297, water 253, horizon 161, buildings 130, trees 78, docks 69, props 67, landmarks 31, sky 25, audio 25
- colliders: props 158, trees 138, buildings 137, roads 71, docks 71

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/terrain/height.bin | 23.1 | 23.7 | 25.3 | 3750 | 3750 |  |  | pre-ready |
| data/buildings/buildings.bin.gz | 56.4 | 57.1 | 66.9 | 3313 | 3313 | 3904 |  | pre-ready |
| data/horizon/ring.webp | 63.4 | 64.6 | 64.9 | 1045 | 1045 |  |  | pre-ready |
| data/roads/areas.bin.gz | 56.8 | 57.7 | 60.5 | 763 | 763 | 2108 |  | pre-ready |
| data/imagery/overview.webp | 373.9 | 374.4 | 374.9 | 739 | 739 |  |  | pre-ready |
| data/horizon/buildings.bin.gz | 283.1 | 284 | 284.3 | 660 | 660 | 1022 |  | pre-ready |
| data/horizon/far.webp | 205.7 | 207.1 | 207.2 | 509 | 508 |  |  | pre-ready |
| data/roads/roads.json | 56.8 | 57.9 | 59.9 | 359 | 1966 |  | gzip | pre-ready |
| data/roads/roads.json | 101.1 | 101.7 | 103.5 | 359 | 1966 |  | gzip | pre-ready |
| data/horizon/far.bin.gz | 205.7 | 206.8 | 206.8 | 292 | 292 | 379 |  | pre-ready |
| data/buildings/footprints.bin.gz | 57.1 | 61.1 | 61.5 | 265 | 265 | 315 |  | pre-ready |
| data/horizon/ring.bin.gz | 63.4 | 64.3 | 64.4 | 230 | 229 | 303 |  | pre-ready |
| data/imagery/high/3_6.webp | 4209.5 | 4211.2 | 4211.5 | 206 | 206 |  |  |  |
| data/imagery/high/3_3.webp | 10043 | 10045 | 10045.4 | 203 | 203 |  |  |  |
| data/imagery/high/5_6.webp | 6492.3 | 6494.3 | 6494.8 | 196 | 195 |  |  |  |
| data/imagery/high/4_5.webp | 5476 | 5477.9 | 5478.3 | 195 | 194 |  |  |  |
| data/imagery/high/4_6.webp | 4709.6 | 4711.8 | 4712.1 | 192 | 192 |  |  |  |
| data/imagery/high/2_6.webp | 4459 | 4460.8 | 4461.3 | 190 | 190 |  |  |  |
| data/imagery/high/3_8.webp | 1926.4 | 1928.4 | 1928.8 | 190 | 190 |  |  |  |
| data/imagery/high/3_5.webp | 5226.3 | 5228.3 | 5228.8 | 189 | 189 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/high/4_3.webp | 10540.9 | 10541.8 | 10542 | 182 | 182 |  |  |  |
| data/imagery/high/3_3.webp | 10043 | 10045 | 10045.4 | 203 | 203 |  |  |  |
| data/imagery/high/4_4.webp | 9275.1 | 9276.7 | 9276.9 | 163 | 163 |  |  |  |
| data/imagery/high/3_4.webp | 9026.7 | 9028.6 | 9028.9 | 170 | 170 |  |  |  |
| data/imagery/high/5_6.webp | 6492.3 | 6494.3 | 6494.8 | 196 | 195 |  |  |  |
| data/imagery/high/4_10.webp | 6241.4 | 6242.3 | 6242.5 | 5 | 5 |  |  |  |
| data/imagery/high/1_8.webp | 5992.9 | 5994.8 | 5995.2 | 173 | 172 |  |  |  |
| data/imagery/high/2_5.webp | 5742.8 | 5744.8 | 5745.2 | 187 | 186 |  |  |  |
| data/imagery/high/4_5.webp | 5476 | 5477.9 | 5478.3 | 195 | 194 |  |  |  |
| data/imagery/high/3_5.webp | 5226.3 | 5228.3 | 5228.8 | 189 | 189 |  |  |  |
| data/imagery/high/1_10.webp | 4976.3 | 4978 | 4978.3 | 5 | 5 |  |  |  |
| data/imagery/high/4_6.webp | 4709.6 | 4711.8 | 4712.1 | 192 | 192 |  |  |  |
| data/imagery/high/2_6.webp | 4459 | 4460.8 | 4461.3 | 190 | 190 |  |  |  |
| data/imagery/high/3_6.webp | 4209.5 | 4211.2 | 4211.5 | 206 | 206 |  |  |  |
| data/imagery/high/3_11.webp | 3942.2 | 3943.9 | 3944.2 | 5 | 5 |  |  |  |
| data/imagery/high/2_11.webp | 3692.5 | 3694.4 | 3694.6 | 5 | 5 |  |  |  |
| data/imagery/high/4_7.webp | 3443 | 3445 | 3445.3 | 180 | 180 |  |  |  |
| data/imagery/high/2_7.webp | 3190.8 | 3191.8 | 3192.1 | 176 | 176 |  |  |  |
| data/imagery/high/3_7.webp | 2942.9 | 2944.3 | 2944.5 | 184 | 184 |  |  |  |
| data/imagery/high/4_8.webp | 2693 | 2695.1 | 2695.6 | 183 | 183 |  |  |  |

### Requests gating ready (last to finish before ready at 410 ms)

Network for the ready path ends at 375 ms; the remaining 35 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/overview.webp | 373.9 | 374.4 | 374.9 | 739 | 739 |  |  | pre-ready |
| assets/flyover-BvBzo9dd.js | 374 | 374.7 | 374.9 | 5 | 10 |  | gzip | pre-ready |
| assets/hud-BV-z2T0c.js | 372 | 372.7 | 372.8 | 10 | 23 |  | gzip | pre-ready |
| assets/hud-C9IKAn8_.css | 372 | 372.5 | 372.6 | 4 | 13 |  | gzip | pre-ready |
| assets/camera-rig-D2a3CkW9.js | 364.7 | 364.9 | 365 | 3 | 5 |  | gzip | pre-ready |
| assets/bike-model-CzRoP3qz.js | 363.8 | 364.2 | 364.3 | 6 | 16 |  | gzip | pre-ready |
| assets/bike-DxW2boNf.js | 362.8 | 363.2 | 363.3 | 7 | 17 |  | gzip | pre-ready |
| data/water/ring.bin.gz | 344.4 | 344.6 | 344.7 | 10 | 10 | 1051 |  | pre-ready |
| data/water/mask.bin.gz | 343.1 | 343.4 | 343.4 | 43 | 43 | 1875 |  | pre-ready |
| data/water/meta.json | 342.3 | 342.7 | 342.8 | 1 | 1 |  | gzip | pre-ready |
| data/imagery/low/9_11.webp | 336.1 | 337.1 | 337.1 | 1 | 0 |  |  | pre-ready |
| data/imagery/low/8_11.webp | 336 | 337 | 337 | 1 | 0 |  |  | pre-ready |

### Duplicate fetches before ready

`data/water/meta.json` ×2 · `data/trees/trees.bin.gz` ×2 · `data/roads/roads.json` ×2 · `data/roads/bridges.json` ×2 · `data/props/props.json` ×2 · `data/docks/docks.json` ×2 · `data/water/mask.bin.gz` ×2 · `data/water/ring.bin.gz` ×2 — 0.55 MB wire wasted

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 28 (0) | 3.84 | 3.83 | 3.83 | 691 | 10542 |
| data/terrain | 2 (2) | 3.75 | 3.75 | 3.75 | 23 | 25 |
| data/buildings | 2 (2) | 3.58 | 3.58 | 4.22 | 56 | 67 |
| data/horizon | 6 (6) | 2.74 | 2.74 | 3.26 | 56 | 284 |
| data/imagery/low | 120 (120) | 1.88 | 1.86 | 1.86 | 64 | 337 |
| data/roads | 6 (6) | 1.53 | 4.86 | 6.21 | 57 | 104 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 374 | 375 |
| assets (js/css) | 40 (40) | 0.32 | 1.03 | 1.03 | 2 | 375 |
| data/trees | 2 (2) | 0.14 | 0.14 | 0.16 | 57 | 62 |
| data/water | 6 (6) | 0.11 | 0.11 | 5.85 | 56 | 345 |
| data/props | 2 (2) | 0.08 | 0.19 | 0.19 | 57 | 62 |
| data/docks | 2 (2) | 0.00 | 0.01 | 0.01 | 57 | 62 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 55 | 55 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 1 |
| data/imagery/manifest.json | 1 (1) | 0.00 | 0.00 | 0.00 | 56 | 56 |

### Longest main-thread tasks (> 50 ms)

279 ms @ 410

## CPU profile (unthrottled, navigation → first flyover frame, self time)

Total sampled: 727 ms

| file | self ms |
|---|---:|
| assets/index-C3Vi76LM.js | 333 |
| ((program)) | 78 |
| assets/build-ETghBvoc.js | 74 |
| assets/three.core-DN3qcTQh.js | 55 |
| ((idle)) | 47 |
| assets/terrain-ZO69sn6Z.js | 25 |
| ((garbage collector)) | 16 |
| assets/colliders-CNBZMb6P.js | 14 |
| assets/props-BqenXzDx.js | 14 |
| assets/roads-DJKYeR7x.js | 8 |
| assets/assets-BGU7o3v_.js | 7 |
| assets/preload-helper-TLS7Qfm2.js | 7 |
| assets/flyover-BvBzo9dd.js | 5 |
| assets/trees-Bdu9do-n.js | 5 |
| (fetch) | 5 |

| function | self ms |
|---|---:|
| `texSubImage2D  assets/index-C3Vi76LM.js:4343` | 164 |
| `C  assets/index-C3Vi76LM.js:4309` | 98 |
| `(program)  ((program))` | 78 |
| `(idle)  ((idle))` | 47 |
| `D  assets/build-ETghBvoc.js:1` | 18 |
| `p  assets/build-ETghBvoc.js:1` | 18 |
| `getHeight  assets/index-C3Vi76LM.js:4367` | 16 |
| `(garbage collector)  ((garbage collector))` | 16 |
| `n  assets/index-C3Vi76LM.js:2` | 13 |
| `w  assets/build-ETghBvoc.js:1` | 11 |
| `i  assets/colliders-CNBZMb6P.js:1` | 11 |
| `v  assets/build-ETghBvoc.js:1` | 7 |
| `h  assets/terrain-ZO69sn6Z.js:1` | 5 |
| `fromBufferAttribute  assets/three.core-DN3qcTQh.js:1` | 5 |
| `u  assets/assets-BGU7o3v_.js:1` | 5 |
| `quad  assets/props-BqenXzDx.js:1` | 5 |
| `getY  assets/three.core-DN3qcTQh.js:1` | 5 |
| `fetch  (fetch)` | 5 |
| `setFromBufferAttribute  assets/three.core-DN3qcTQh.js:1` | 5 |
| `getNormal  assets/index-C3Vi76LM.js:4367` | 5 |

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

## Top 5 opportunities (estimated savings on time-to-first-flyover-frame)

| # | opportunity | evidence | est. saving @25 Mbit | @10 Mbit |
|---|---|---|---:|---:|
| 1 | **Take the horizon off the ready path.** Load `horizon/` after the first frame, behind fog, maybe with a tiny placeholder ring. If it must stay, ship a smaller ring texture first. | 2.74 MB, all pre-ready. Its three steps run **one after another**: ring.bin + ring.webp (1.04 MB, slow TTFB because it shares bandwidth) → far.bin + far.webp → buildings.bin.gz, which ends at 5.05 s, right before the bike/HUD imports that end the ready path. | **−0.9 s** (−2.7 MB) | −2.2 s |
| 2 | **Compress height.bin, and stop it blocking every other fetch.** Encode it as row-delta u16, split into byte planes, then gzip (`.bin.gz`). Start layer/collider data fetches during the heightfield load, not after. | 3.75 MB raw. It is the **only request from 0.28 → 1.53 s**: every layer waits on `Heightfield.load()`. Measured on the real file: gzip −9 2.41 MB; delta + byte-planar + gzip **1.41 MB** (lossless); 5 cm quantised 1.0 MB. | **−0.75 s** (−2.3 MB) + ~0.1 s of serial gap | −1.9 s |
| 3 | **Split buildings into core + outer.** Load the chunks in the initial flyover view first and stream the rest after the first frame. | buildings.bin.gz 3.31 MB is already meshopt + u16-quantised (gzip only gets it from 3.90 → 3.31; brotli 3.03), so the remaining gain is *when*, not *how*. It is the longest layer (3.4 s), 1.65 → 4.92 s. | ~−0.5 s (−1.5 MB deferred, est.) | −1.2 s |
| 4 | **Rework the imagery bootstrap.** Pack the 120 low-res tiles into 1–4 atlases, or derive them from `overview.webp`. Load only the tiles the opening shot sees before ready. Fetch overview.webp (minimap only) after the first frame. | imagery/low: 120 requests, 1.88 MB, 8 at a time, 1.80 → 4.36 s pre-ready. Uploading them costs 164 ms of `texSubImage2D` main-thread time (CPU profile). overview.webp (0.74 MB) is fetched right at ready and competes with the first-frame window. | ~−0.4 s (request overhead + ~1 MB deferred) | −0.9 s |
| 5 | **Small fixes along the critical path.** (a) Memoise `assets.loadBinary/loadJSON` per path: 8 files are fetched **twice** (layer + colliders): roads.json, bridges.json, props.json, docks.json, trees.bin.gz, water/meta+mask+ring. That wastes 0.55 MB, and roads.json (1.97 MB) is JSON-parsed twice. (b) Start the `player/bike.js → bike-model → camera-rig → ui/hud.js → intro/flyover.js` imports at boot, in parallel with the layers: today they form a serial chain of 5 round trips (4.96 → 5.23 s). (c) Pre-compile shaders (`renderer.compileAsync(scene, camera)`) and pre-upload textures while the loading screen is up. The first flyover frame is a **~290 ms long task**, and 640 ms with the CPU ×4. | waterfall, "Duplicate fetches", "Longest main-thread tasks" | **−0.6 s** (0.18 + 0.2 + 0.28) | −0.9 s |

Together these should bring the first frame to **~2.5 s @ 25 Mbit** and **~5 s @ 10 Mbit**: about 5 MB left on the ready path.

Candidates checked and ranked lower:
- **roads.json** is only 0.36 MB on the wire (Pages gzips JSON: 1.97 → 0.36 MB). It matters because of the duplicate fetch and the double parse (#5a), not its size.
- **roads/areas.bin.gz** is pre-gzipped at a weak level: 0.76 MB, vs 0.53 MB if re-encoded with brotli and gunzipped in JS. That could save about 0.2 MB.
- **Buildings decode and geometry build**: `build-*.js` (roads/areas geometry) shows ~74 ms self time and terrain ~25 ms on this CPU. All of it overlaps the downloads. It would only matter on slow CPUs, and even at ×4 throttling the ready tail stays ~30 ms.
- **water/mask.bin.gz** is 43 kB on the wire and 1.9 MB after gunzip, so it is cheap to fetch. The water layer loads it at 1.6 s. A second consumer loads meta + mask + ring again at 4.38 s, gunzipping 2.9 MB a second time; memoisation (#5a) fixes this too.

## How to run

```sh
node tools/bench-load.mjs                                   # build -> /tmp/perf-dist, 25mbit + fast, 3 cold runs each
node tools/bench-load.mjs --no-build --profiles 25mbit,10mbit,fast --profile-cpu
node tools/bench-load.mjs --no-build --profiles 25mbit --cpu-throttle 4 --out reports/perf/cpu4x
node tools/bench-load.mjs --no-build --profiles 25mbit --runs 1 --trace   # + Chrome trace (DevTools Performance)
node tools/static-server.mjs --root /tmp/perf-dist --port 4180            # serve a build like GitHub Pages
```
Each run writes `reports/perf/latest.md`, `latest.json` and `bench-<timestamp>.json`. This file and `baseline.json` are the frozen baseline: compare against them.

