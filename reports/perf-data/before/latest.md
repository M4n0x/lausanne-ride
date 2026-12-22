# Load-time benchmark

2026-12-22T19:13:50.548Z · Chromium 161.0.8219.4 · GPU (ANGLE Metal) · cold cache, fresh context per run · median of 3 runs
Build: `/tmp/perf-dist-data-before` · served by tools/static-server.mjs (GitHub Pages-like: gzip text only, no-store)

## Headline (median)

| metric | 25mbit | 10mbit | fast |
|---|---:|---:|---:|
| loading screen painted (FCP) | 0.24 s | 0.39 s | 0.05 s |
| `__game.ready` | 3.56 s | 8.47 s | 0.52 s |
| **first flyover frame** (goal < 20 s) | **3.60 s** | **8.51 s** | **0.56 s** |
| visually complete (requests of first 10 s of flyover done) | 8.13 s | 19.07 s | 2.03 s |
| last byte before ready → ready (main-thread tail) | 0.13 s | 0.14 s | 0.28 s |
| transferred before ready | 10.18 MB (66 req) | 10.18 MB (66 req) | 10.18 MB (66 req) |
| transferred total (to visually complete) | 24.26 MB | 23.13 MB | 26.11 MB |
| decoded total (HTTP) / after app gunzip | 26.75 / 32.34 MB | 25.63 / 31.21 MB | 28.60 / 34.18 MB |
| long tasks before ready (count / ms) | 2 / 143 ms | 2 / 138 ms | 0 / 0 ms |
| long tasks in flyover window (count / ms) | 1 / 66 ms | 1 / 66 ms | 1 / 68 ms |
| flyover frame interval median / p95 / max | 16.7 / 17.5 / 81.8 ms | 16.7 / 17.5 / 80.2 ms | 16.7 / 17.6 / 81.6 ms |
| frames > 50 ms in flyover window | 1 | 2 | 1 |
| render() CPU median / p95 | 0.8 / 1.5 ms | 1.1 / 1.5 ms | 0.9 / 1.9 ms |
| JS heap at ready / after window | 280.1 / 187.4 MB | 225 / 175.6 MB | 170.2 / 182 MB |
| draw calls / triangles at t=0 flyover frame | 217 / 1.68 M | 217 / 1.68 M | 217 / 1.68 M |

Per-run values (ready / first frame / visually complete):

- 25mbit: 3.56 s / 3.61 s / 8.13 s · 3.56 s / 3.60 s / 8.12 s · 3.56 s / 3.60 s / 8.13 s
- 10mbit: 8.47 s / 8.51 s / 19.09 s · 8.47 s / 8.51 s / 18.95 s · 8.46 s / 8.50 s / 19.07 s
- fast: 0.52 s / 0.56 s / 2.03 s · 0.51 s / 0.55 s / 2.02 s · 1.57 s / 1.64 s / 3.10 s

## Waterfall — 25mbit (25 Mbit/s down / 5 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 1361, ready 3396

- layers: buildings 1929, roads 1176, terrain 1168, water 79, horizon 78, docks 76, props 76, landmarks 76, trees 37, sky 22, audio 22
- colliders: buildings 752, props 631, roads 76, docks 76, trees 68

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/terrain/height.bin | 135.2 | 175.9 | 1569.2 | 3750 | 3750 |  |  | pre-ready |
| data/buildings/buildings.bin.gz | 1577.5 | 1622.7 | 3433.3 | 3394 | 3394 | 4023 |  | pre-ready |
| data/horizon/ring.webp | 3605.3 | 3647.8 | 5261.6 | 1045 | 1045 |  |  |  |
| data/roads/areas.bin.gz | 1577.7 | 1623.7 | 2579.4 | 763 | 763 | 2108 |  | pre-ready |
| data/imagery/overview.webp | 1659.3 | 1701.9 | 2602.9 | 739 | 739 |  |  | pre-ready |
| data/horizon/buildings.bin.gz | 3605.5 | 3648.4 | 4728.3 | 660 | 660 | 1022 |  |  |
| data/imagery/low-atlas/1.webp | 5108.2 | 5151.7 | 6171.2 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 5108.1 | 5150.7 | 6157.8 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 5108.2 | 5303.8 | 6297 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 5382.3 | 6214.4 | 6942.6 | 509 | 508 |  |  |  |
| data/buildings/footprints.bin.gz | 1577.7 | 1623.3 | 2227.1 | 397 | 397 | 600 |  | pre-ready |
| data/roads/roads.json | 1578.4 | 1624.7 | 2180 | 359 | 1966 |  | gzip | pre-ready |
| data/horizon/far.bin.gz | 5382.4 | 5558.7 | 6082.9 | 292 | 292 | 379 |  |  |
| data/horizon/ring.bin.gz | 519.2 | 646.4 | 793.3 | 230 | 229 | 303 |  | pre-ready |
| data/imagery/high/3_6.webp | 4741.5 | 4783.6 | 5086.4 | 206 | 206 |  |  |  |
| data/imagery/high/6_0.webp | 7489.3 | 7530.6 | 7755.2 | 205 | 205 |  |  |  |
| data/imagery/high/5_5.webp | 5863.3 | 5997 | 6345 | 205 | 204 |  |  |  |
| data/imagery/high/5_0.webp | 7302.3 | 7344.3 | 7558.9 | 204 | 203 |  |  |  |
| data/imagery/high/3_3.webp | 6392.4 | 6434.7 | 6728.6 | 203 | 203 |  |  |  |
| data/imagery/high/6_5.webp | 7994.6 | 8035.6 | 8128.7 | 202 | 202 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/high/6_5.webp | 7994.6 | 8035.6 | 8128.7 | 202 | 202 |  |  |  |
| data/imagery/high/7_3.webp | 7892.3 | 7934.5 | 8092.7 | 198 | 198 |  |  |  |
| data/imagery/high/2_1.webp | 7793.4 | 7835.4 | 8032.6 | 188 | 187 |  |  |  |
| data/imagery/high/7_0.webp | 7765.1 | 7806.6 | 8006.8 | 177 | 177 |  |  |  |
| data/imagery/high/7_1.webp | 7755.6 | 7796.5 | 7994.3 | 180 | 180 |  |  |  |
| data/imagery/high/7_2.webp | 7677.2 | 7719.2 | 7892 | 180 | 180 |  |  |  |
| data/imagery/high/6_4.webp | 7559.2 | 7601.2 | 7793.1 | 185 | 185 |  |  |  |
| data/imagery/high/3_0.webp | 7518.8 | 7560.2 | 7764.8 | 184 | 184 |  |  |  |
| data/imagery/high/6_0.webp | 7489.3 | 7530.6 | 7755.2 | 205 | 205 |  |  |  |
| data/imagery/high/4_0.webp | 7433.9 | 7475.8 | 7676.9 | 192 | 192 |  |  |  |
| data/imagery/high/5_0.webp | 7302.3 | 7344.3 | 7558.9 | 204 | 203 |  |  |  |
| data/imagery/high/6_1.webp | 7270.8 | 7312.2 | 7517.3 | 186 | 186 |  |  |  |
| data/imagery/high/6_3.webp | 7241.4 | 7282.9 | 7488.9 | 193 | 193 |  |  |  |
| data/imagery/high/6_2.webp | 7203.6 | 7245.4 | 7433.6 | 184 | 183 |  |  |  |
| data/imagery/high/5_1.webp | 7072.4 | 7114.4 | 7301.3 | 179 | 179 |  |  |  |
| data/imagery/high/3_1.webp | 7031.6 | 7073.6 | 7270.4 | 184 | 184 |  |  |  |
| data/imagery/high/4_1.webp | 7014.4 | 7055.8 | 7241.1 | 170 | 169 |  |  |  |
| data/imagery/high/5_2.webp | 6969 | 7011.2 | 7203.2 | 188 | 188 |  |  |  |
| data/imagery/high/2_2.webp | 6812.8 | 6855.2 | 7072.1 | 194 | 194 |  |  |  |
| data/imagery/high/4_2.webp | 6747.5 | 6789.9 | 7031.4 | 186 | 186 |  |  |  |

### Requests gating ready (last to finish before ready at 3558 ms)

Network for the ready path ends at 3433 ms; the remaining 124 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 1577.5 | 1622.7 | 3433.3 | 3394 | 3394 | 4023 |  | pre-ready |
| data/imagery/overview.webp | 1659.3 | 1701.9 | 2602.9 | 739 | 739 |  |  | pre-ready |
| data/roads/areas.bin.gz | 1577.7 | 1623.7 | 2579.4 | 763 | 763 | 2108 |  | pre-ready |
| data/buildings/roofways.json | 2288.1 | 2330.2 | 2330.3 | 1 | 1 |  | gzip | pre-ready |
| data/buildings/footprints.bin.gz | 1577.7 | 1623.3 | 2227.1 | 397 | 397 | 600 |  | pre-ready |
| data/roads/roads.json | 1578.4 | 1624.7 | 2180 | 359 | 1966 |  | gzip | pre-ready |
| data/imagery/manifest.json | 1599.8 | 1642.4 | 1642.6 | 1 | 1 |  | gzip | pre-ready |
| assets/service-Ca3LZDFA.js | 1577.9 | 1624.2 | 1624.3 | 0 | 0 |  | gzip | pre-ready |
| data/terrain/height.bin | 135.2 | 175.9 | 1569.2 | 3750 | 3750 |  |  | pre-ready |
| data/horizon/ring.bin.gz | 519.2 | 646.4 | 793.3 | 230 | 229 | 303 |  | pre-ready |
| data/water/mask.bin.gz | 516.1 | 601.8 | 645.5 | 43 | 43 | 1875 |  | pre-ready |
| data/trees/trees.bin.gz | 172.9 | 556.1 | 639.2 | 68 | 68 | 77 |  | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 65 (0) | 9.73 | 9.72 | 9.72 | 3559 | 8129 |
| data/buildings | 3 (3) | 3.79 | 3.79 | 4.62 | 1578 | 3433 |
| data/terrain | 2 (2) | 3.75 | 3.75 | 3.75 | 47 | 1569 |
| data/horizon | 6 (2) | 2.74 | 2.74 | 3.26 | 173 | 6943 |
| data/imagery/low-atlas | 4 (0) | 1.84 | 1.84 | 1.84 | 5108 | 6297 |
| data/roads | 4 (4) | 1.17 | 2.89 | 4.24 | 173 | 2579 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 1659 | 2603 |
| assets (js/css) | 45 (45) | 0.33 | 1.06 | 1.06 | 46 | 1624 |
| data/trees | 1 (1) | 0.07 | 0.07 | 0.08 | 173 | 639 |
| data/water | 3 (3) | 0.05 | 0.05 | 2.93 | 173 | 646 |
| data/props | 1 (1) | 0.04 | 0.08 | 0.08 | 173 | 610 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 173 | 567 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 173 | 560 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 1600 | 5108 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 44 |

### Longest main-thread tasks (> 50 ms)

83 ms @ 1574 · 66 ms @ 5316 · 58 ms @ 2230


## Waterfall — 10mbit (10 Mbit/s down / 2 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 3382, ready 8162

- layers: buildings 4663, roads 2652, terrain 2584, horizon 80, water 80, docks 77, props 77, landmarks 77, trees 38, sky 23, audio 23
- colliders: buildings 1683, props 1494, roads 77, docks 77, trees 69

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/terrain/height.bin | 145.7 | 189.2 | 3746.1 | 3750 | 3750 |  |  | pre-ready |
| data/buildings/buildings.bin.gz | 3753.6 | 3797.5 | 8324.2 | 3394 | 3394 | 4023 |  | pre-ready |
| data/horizon/ring.webp | 8512.9 | 8559.2 | 13332.8 | 1045 | 1045 |  |  |  |
| data/roads/areas.bin.gz | 3753.8 | 3799.8 | 6218 | 763 | 763 | 2108 |  | pre-ready |
| data/imagery/overview.webp | 3837 | 3882.8 | 6220.4 | 739 | 739 |  |  | pre-ready |
| data/horizon/buildings.bin.gz | 8513.1 | 8560.5 | 11543.5 | 660 | 660 | 1022 |  |  |
| data/imagery/low-atlas/1.webp | 10260.4 | 11214.8 | 13912.2 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 10260.3 | 10740.9 | 13410.8 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 10260.4 | 11240 | 13894.4 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 13458.3 | 13963.7 | 16060.4 | 509 | 508 |  |  |  |
| data/buildings/footprints.bin.gz | 3753.7 | 3798.9 | 5337.3 | 397 | 397 | 600 |  | pre-ready |
| data/roads/roads.json | 3754.5 | 3802.4 | 5218.5 | 359 | 1966 |  | gzip | pre-ready |
| data/horizon/far.bin.gz | 13458.4 | 13571.6 | 14901.3 | 292 | 292 | 379 |  |  |
| data/horizon/ring.bin.gz | 705.8 | 905.6 | 1306.4 | 230 | 229 | 303 |  | pre-ready |
| data/imagery/high/3_6.webp | 9596.3 | 9642.9 | 10595.6 | 206 | 206 |  |  |  |
| data/imagery/high/6_0.webp | 17850 | 17894 | 18506 | 205 | 205 |  |  |  |
| data/imagery/high/5_5.webp | 14227.3 | 14382.8 | 15263.6 | 205 | 204 |  |  |  |
| data/imagery/high/5_0.webp | 17649.5 | 17693.6 | 18302.1 | 204 | 203 |  |  |  |
| data/imagery/high/3_3.webp | 15269.9 | 15315.2 | 16089.2 | 203 | 203 |  |  |  |
| data/imagery/high/1_6.webp | 10694.2 | 11590.4 | 12525.3 | 197 | 197 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/high/7_0.webp | 18586.9 | 18632 | 19158.9 | 177 | 177 |  |  |  |
| data/imagery/high/7_1.webp | 18507.4 | 18551.6 | 19088 | 180 | 180 |  |  |  |
| data/imagery/high/7_2.webp | 18417.6 | 18461.7 | 18996.8 | 180 | 180 |  |  |  |
| data/imagery/high/6_4.webp | 18302.4 | 18347.6 | 18897.2 | 185 | 185 |  |  |  |
| data/imagery/high/3_0.webp | 17996.3 | 18040.3 | 18586.4 | 184 | 184 |  |  |  |
| data/imagery/high/6_0.webp | 17850 | 17894 | 18506 | 205 | 205 |  |  |  |
| data/imagery/high/4_0.webp | 17798.3 | 17842.4 | 18417.2 | 192 | 192 |  |  |  |
| data/imagery/high/5_0.webp | 17649.5 | 17693.6 | 18302.1 | 204 | 203 |  |  |  |
| data/imagery/high/6_1.webp | 17395.1 | 17440.2 | 17996 | 186 | 186 |  |  |  |
| data/imagery/high/6_3.webp | 17231.9 | 17276 | 17849.7 | 193 | 193 |  |  |  |
| data/imagery/high/6_2.webp | 17203.3 | 17247 | 17798 | 184 | 183 |  |  |  |
| data/imagery/high/5_1.webp | 17078.4 | 17122.4 | 17649.2 | 179 | 179 |  |  |  |
| data/imagery/high/3_1.webp | 16808.6 | 16853.6 | 17394.8 | 184 | 184 |  |  |  |
| data/imagery/high/4_1.webp | 16679.9 | 16724 | 17231.6 | 170 | 169 |  |  |  |
| data/imagery/high/5_2.webp | 16598.3 | 16642.4 | 17202.8 | 188 | 188 |  |  |  |
| data/imagery/high/2_2.webp | 16455.4 | 16499.6 | 17078 | 194 | 194 |  |  |  |
| data/imagery/high/4_2.webp | 16208.3 | 16252.4 | 16808.1 | 186 | 186 |  |  |  |
| data/imagery/high/3_2.webp | 16089.5 | 16133.6 | 16679.6 | 184 | 183 |  |  |  |
| data/imagery/high/5_3.webp | 15993.6 | 16038.8 | 16598 | 187 | 187 |  |  |  |
| data/imagery/high/2_3.webp | 15841.2 | 15887.6 | 16455.1 | 177 | 177 |  |  |  |

### Requests gating ready (last to finish before ready at 8468 ms)

Network for the ready path ends at 8324 ms; the remaining 144 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 3753.6 | 3797.5 | 8324.2 | 3394 | 3394 | 4023 |  | pre-ready |
| data/imagery/overview.webp | 3837 | 3882.8 | 6220.4 | 739 | 739 |  |  | pre-ready |
| data/roads/areas.bin.gz | 3753.8 | 3799.8 | 6218 | 763 | 763 | 2108 |  | pre-ready |
| data/buildings/roofways.json | 5391.8 | 5436.8 | 5437 | 1 | 1 |  | gzip | pre-ready |
| data/buildings/footprints.bin.gz | 3753.7 | 3798.9 | 5337.3 | 397 | 397 | 600 |  | pre-ready |
| data/roads/roads.json | 3754.5 | 3802.4 | 5218.5 | 359 | 1966 |  | gzip | pre-ready |
| data/imagery/manifest.json | 3777 | 3822.8 | 3823 | 1 | 1 |  | gzip | pre-ready |
| assets/service-Ca3LZDFA.js | 3753.9 | 3801.3 | 3801.4 | 0 | 0 |  | gzip | pre-ready |
| data/terrain/height.bin | 145.7 | 189.2 | 3746.1 | 3750 | 3750 |  |  | pre-ready |
| data/horizon/ring.bin.gz | 705.8 | 905.6 | 1306.4 | 230 | 229 | 303 |  | pre-ready |
| data/trees/trees.bin.gz | 321.2 | 738.5 | 978.8 | 68 | 68 | 77 |  | pre-ready |
| data/water/mask.bin.gz | 698.5 | 792.8 | 954.8 | 43 | 43 | 1875 |  | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 59 (0) | 8.67 | 8.65 | 8.65 | 8469 | 19159 |
| data/buildings | 3 (3) | 3.79 | 3.79 | 4.62 | 3754 | 8324 |
| data/terrain | 2 (2) | 3.75 | 3.75 | 3.75 | 50 | 3746 |
| data/horizon | 6 (2) | 2.74 | 2.74 | 3.26 | 321 | 16060 |
| data/imagery/low-atlas | 5 (0) | 1.96 | 1.96 | 1.96 | 10260 | 14504 |
| data/roads | 4 (4) | 1.17 | 2.89 | 4.24 | 321 | 6218 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 3837 | 6220 |
| assets (js/css) | 45 (45) | 0.33 | 1.06 | 1.06 | 49 | 3801 |
| data/trees | 1 (1) | 0.07 | 0.07 | 0.08 | 321 | 979 |
| data/water | 3 (3) | 0.05 | 0.05 | 2.93 | 321 | 955 |
| data/props | 1 (1) | 0.04 | 0.08 | 0.08 | 321 | 896 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 321 | 770 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 321 | 747 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 3777 | 10260 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 46 |

### Longest main-thread tasks (> 50 ms)

84 ms @ 3750 · 66 ms @ 13392 · 52 ms @ 5340


## Waterfall — fast (unthrottled (localhost)), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 16, ready 498

- layers: roads 414, terrain 369, horizon 284, water 282, buildings 281, trees 121, landmarks 55, props 53, docks 31, audio 19, sky 17
- colliders: buildings 304, trees 121, props 85, roads 34, docks 31

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/terrain/height.bin | 9.4 | 11.3 | 33.1 | 3750 | 3750 |  |  | pre-ready |
| data/buildings/buildings.bin.gz | 49.9 | 51.2 | 72.8 | 3394 | 3394 | 4023 |  | pre-ready |
| data/horizon/ring.webp | 560 | 561.8 | 562.3 | 1045 | 1045 |  |  |  |
| data/roads/areas.bin.gz | 50 | 52.7 | 53.1 | 763 | 763 | 2108 |  | pre-ready |
| data/imagery/overview.webp | 145.2 | 146.5 | 146.8 | 739 | 739 |  |  | pre-ready |
| data/horizon/buildings.bin.gz | 560.1 | 563 | 563.4 | 660 | 660 | 1022 |  |  |
| data/imagery/low-atlas/1.webp | 686.9 | 690.3 | 690.9 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/1.webp | 2023.8 | 2025.3 | 2025.6 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 686.9 | 692.9 | 693.7 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/0.webp | 2023.7 | 2024.6 | 2024.9 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 686.9 | 691.2 | 691.8 | 570 | 569 |  |  |  |
| data/imagery/low-atlas/2.webp | 2023.8 | 2026.2 | 2026.7 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 686.5 | 687.7 | 688.1 | 509 | 508 |  |  |  |
| data/buildings/footprints.bin.gz | 50 | 52 | 52.2 | 397 | 397 | 600 |  | pre-ready |
| data/roads/roads.json | 50.5 | 53.1 | 56 | 359 | 1966 |  | gzip | pre-ready |
| data/horizon/far.bin.gz | 686.8 | 692.8 | 693.4 | 292 | 292 | 379 |  |  |
| data/horizon/ring.bin.gz | 71.7 | 76.3 | 76.4 | 230 | 229 | 303 |  | pre-ready |
| data/imagery/high/3_6.webp | 595.8 | 596.8 | 597 | 206 | 206 |  |  |  |
| data/imagery/high/6_0.webp | 711.4 | 712.4 | 712.6 | 205 | 205 |  |  |  |
| data/imagery/high/5_5.webp | 691.5 | 693.9 | 694.2 | 205 | 204 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/low-atlas/3.webp | 2023.8 | 2026.9 | 2027.1 | 118 | 118 |  |  |  |
| data/imagery/low-atlas/2.webp | 2023.8 | 2026.2 | 2026.7 | 570 | 569 |  |  |  |
| data/imagery/low-atlas/1.webp | 2023.8 | 2025.3 | 2025.6 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 2023.7 | 2024.6 | 2024.9 | 572 | 572 |  |  |  |
| data/imagery/manifest.json | 2022.1 | 2023.1 | 2023.2 | 1 | 1 |  | gzip |  |
| data/imagery/high/6_5.webp | 714.4 | 715.1 | 715.2 | 202 | 202 |  |  |  |
| data/imagery/high/7_3.webp | 713.7 | 714.5 | 714.9 | 198 | 198 |  |  |  |
| data/imagery/high/2_1.webp | 713.2 | 714.3 | 714.4 | 188 | 187 |  |  |  |
| data/imagery/high/7_0.webp | 712.9 | 714.2 | 714.3 | 177 | 177 |  |  |  |
| data/imagery/high/7_1.webp | 712.8 | 713.8 | 714 | 180 | 180 |  |  |  |
| data/imagery/high/7_2.webp | 712.3 | 713.2 | 713.4 | 180 | 180 |  |  |  |
| data/imagery/high/6_4.webp | 711.5 | 712.8 | 713 | 185 | 185 |  |  |  |
| data/imagery/high/3_0.webp | 711.5 | 712.6 | 712.7 | 184 | 184 |  |  |  |
| data/imagery/high/6_0.webp | 711.4 | 712.4 | 712.6 | 205 | 205 |  |  |  |
| data/imagery/high/4_0.webp | 710.7 | 711.9 | 712.2 | 192 | 192 |  |  |  |
| data/imagery/high/5_0.webp | 709.1 | 710.8 | 711.1 | 204 | 203 |  |  |  |
| data/imagery/high/6_3.webp | 709 | 710.2 | 710.7 | 193 | 193 |  |  |  |
| data/imagery/high/6_1.webp | 709 | 710.4 | 710.7 | 186 | 186 |  |  |  |
| data/imagery/high/6_2.webp | 708.9 | 709.9 | 710.1 | 184 | 183 |  |  |  |
| data/imagery/high/5_1.webp | 702.8 | 703.8 | 704 | 179 | 179 |  |  |  |

### Requests gating ready (last to finish before ready at 515 ms)

Network for the ready path ends at 244 ms; the remaining 270 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/roofways.json | 243.6 | 244.2 | 244.3 | 1 | 1 |  | gzip | pre-ready |
| data/imagery/overview.webp | 145.2 | 146.5 | 146.8 | 739 | 739 |  |  | pre-ready |
| data/horizon/ring.bin.gz | 71.7 | 76.3 | 76.4 | 230 | 229 | 303 |  | pre-ready |
| data/water/ring.bin.gz | 71.4 | 75.7 | 75.8 | 10 | 10 | 1051 |  | pre-ready |
| data/water/mask.bin.gz | 71.4 | 75.1 | 75.3 | 43 | 43 | 1875 |  | pre-ready |
| data/buildings/buildings.bin.gz | 49.9 | 51.2 | 72.8 | 3394 | 3394 | 4023 |  | pre-ready |
| data/imagery/manifest.json | 67 | 67.8 | 67.9 | 1 | 1 |  | gzip | pre-ready |
| data/roads/roads.json | 50.5 | 53.1 | 56 | 359 | 1966 |  | gzip | pre-ready |
| data/roads/areas.bin.gz | 50 | 52.7 | 53.1 | 763 | 763 | 2108 |  | pre-ready |
| assets/service-Ca3LZDFA.js | 50.1 | 52.9 | 53 | 0 | 0 |  | gzip | pre-ready |
| data/buildings/footprints.bin.gz | 50 | 52 | 52.2 | 397 | 397 | 600 |  | pre-ready |
| data/landmarks/landmarks.json | 29.5 | 37.6 | 38 | 2 | 6 |  | gzip | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 66 (0) | 9.74 | 9.73 | 9.73 | 515 | 715 |
| data/buildings | 3 (3) | 3.79 | 3.79 | 4.62 | 50 | 244 |
| data/terrain | 2 (2) | 3.75 | 3.75 | 3.75 | 5 | 33 |
| data/imagery/low-atlas | 8 (0) | 3.68 | 3.68 | 3.68 | 687 | 2027 |
| data/horizon | 6 (2) | 2.74 | 2.74 | 3.26 | 29 | 693 |
| data/roads | 4 (4) | 1.17 | 2.89 | 4.24 | 29 | 56 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 145 | 147 |
| assets (js/css) | 45 (45) | 0.33 | 1.06 | 1.06 | 2 | 53 |
| data/trees | 1 (1) | 0.07 | 0.07 | 0.08 | 29 | 37 |
| data/water | 3 (3) | 0.05 | 0.05 | 2.93 | 29 | 76 |
| data/props | 1 (1) | 0.04 | 0.08 | 0.08 | 30 | 37 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 30 | 38 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 29 | 37 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 67 | 2023 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 1 |

### Longest main-thread tasks (> 50 ms)

68 ms @ 618 · 52 ms @ 191

## Size audit (files in the build)

| file | on disk | raw | gzip -9 | brotli 11 |
|---|---:|---:|---:|---:|
| data/terrain/height.bin | 3.75 | 3.75 | 2.38 | 1.76 |
| data/roads/roads.json | 1.97 | 1.97 | 0.35 | 0.28 |
| data/roads/areas.bin.gz | 0.76 | 2.11 | 0.84 | 0.53 |
| data/buildings/buildings.bin.gz | 3.39 | 4.02 | 3.39 | 3.10 |
| data/buildings/footprints.bin.gz | 0.40 | 0.60 | 0.40 | 0.33 |
| data/horizon/ring.webp | 1.04 | 1.04 | 1.04 | 1.04 |
| data/horizon/far.webp | 0.51 | 0.51 | 0.51 | 0.51 |
| data/horizon/buildings.bin.gz | 0.66 | 1.02 | 0.66 | 0.45 |
| data/horizon/far.bin.gz | 0.29 | 0.38 | 0.29 | 0.27 |
| data/horizon/ring.bin.gz | 0.23 | 0.30 | 0.23 | 0.22 |
| data/imagery/overview.webp | 0.74 | 0.74 | 0.74 | 0.74 |
| data/props/props.json | 0.08 | 0.08 | 0.04 | 0.02 |
| data/roads/bridges.json | 0.16 | 0.16 | 0.05 | 0.03 |
| imagery/low (120 files) | 1.86 | | | |
| imagery/high (120 files, streamed) | 18.34 | | | |

<!-- OPPORTUNITIES -->
