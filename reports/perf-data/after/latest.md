# Load-time benchmark

2026-12-22T19:26:54.877Z · Chromium 161.0.8219.4 · GPU (ANGLE Metal) · cold cache, fresh context per run · median of 3 runs
Build: `/tmp/perf-dist-data` · served by tools/static-server.mjs (GitHub Pages-like: gzip text only, no-store)

## Headline (median)

| metric | 25mbit | 10mbit | fast |
|---|---:|---:|---:|
| loading screen painted (FCP) | 0.24 s | 0.39 s | 0.08 s |
| `__game.ready` | 2.67 s | 6.37 s | 1.54 s |
| **first flyover frame** (goal < 20 s) | **2.70 s** | **6.40 s** | **1.60 s** |
| visually complete (requests of first 10 s of flyover done) | 7.25 s | 16.85 s | 3.06 s |
| last byte before ready → ready (main-thread tail) | 0.13 s | 0.13 s | 1.40 s |
| transferred before ready | 7.54 MB (66 req) | 7.54 MB (66 req) | 7.54 MB (66 req) |
| transferred total (to visually complete) | 21.63 MB | 20.32 MB | 23.47 MB |
| decoded total (HTTP) / after app gunzip | 24.12 / 32.34 MB | 22.82 / 31.04 MB | 25.96 / 34.18 MB |
| long tasks before ready (count / ms) | 2 / 138 ms | 2 / 143 ms | 0 / 0 ms |
| long tasks in flyover window (count / ms) | 1 / 65 ms | 1 / 66 ms | 1 / 64 ms |
| flyover frame interval median / p95 / max | 16.7 / 17.5 / 74 ms | 16.7 / 17.4 / 76.4 ms | 16.7 / 17.6 / 76.5 ms |
| frames > 50 ms in flyover window | 2 | 2 | 2 |
| render() CPU median / p95 | 0.9 / 1.8 ms | 0.9 / 1.3 ms | 1 / 2.3 ms |
| JS heap at ready / after window | 211.1 / 178.6 MB | 210 / 158 MB | 166.9 / 159.4 MB |
| draw calls / triangles at t=0 flyover frame | 217 / 1.38 M | 217 / 1.38 M | 217 / 1.38 M |

Per-run values (ready / first frame / visually complete):

- 25mbit: 2.67 s / 2.70 s / 7.25 s · 2.67 s / 2.71 s / 7.28 s · 2.67 s / 2.70 s / 7.23 s
- 10mbit: 6.37 s / 6.40 s / 16.85 s · 6.37 s / 6.41 s / 16.80 s · 6.37 s / 6.40 s / 16.97 s
- fast: 0.50 s / 0.53 s / 2.01 s · 1.54 s / 1.60 s / 3.07 s · 1.54 s / 1.60 s / 3.06 s

## Waterfall — 25mbit (25 Mbit/s down / 5 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 463, ready 2507

- layers: buildings 1939, roads 1167, terrain 1160, horizon 76, water 71, docks 70, props 70, landmarks 70, trees 35, audio 19, sky 18
- colliders: buildings 702, props 631, roads 70, docks 70, trees 60

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 680.8 | 721.9 | 2536.4 | 3394 | 3394 | 4023 |  | pre-ready |
| data/terrain/height.ff7a94d6.gz | 135.4 | 176.1 | 654.7 | 1112 | 1112 | 3750 |  | pre-ready |
| data/horizon/ring.webp | 2707.5 | 2749.9 | 4349.8 | 1045 | 1045 |  |  |  |
| data/roads/areas.bin.gz | 681 | 723 | 1681.5 | 763 | 763 | 2108 |  | pre-ready |
| data/imagery/overview.webp | 767.1 | 809.3 | 1706.9 | 739 | 739 |  |  | pre-ready |
| data/horizon/buildings.bin.gz | 2707.6 | 2750.9 | 3831.3 | 660 | 660 | 1022 |  |  |
| data/imagery/low-atlas/1.webp | 4217.2 | 4392 | 5409.2 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 4217.1 | 4260 | 5275.2 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 4217.2 | 4422.2 | 5422.1 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 4475.5 | 5413.4 | 6125.8 | 509 | 508 |  |  |  |
| data/buildings/footprints.bin.gz | 680.9 | 722.4 | 1329.7 | 397 | 397 | 600 |  | pre-ready |
| data/roads/roads.json | 681.7 | 724.7 | 1283.1 | 359 | 1966 |  | gzip | pre-ready |
| data/horizon/far.bin.gz | 4475.7 | 4641.1 | 5176.4 | 292 | 292 | 379 |  |  |
| data/horizon/ring.bin.gz | 519.7 | 648 | 743.1 | 230 | 229 | 303 |  | pre-ready |
| data/imagery/high/3_6.webp | 3850.9 | 3892.7 | 4195.7 | 206 | 206 |  |  |  |
| data/imagery/high/6_0.webp | 6557.2 | 6599.5 | 6793.9 | 205 | 205 |  |  |  |
| data/imagery/high/5_5.webp | 4598.4 | 5005.4 | 5371.3 | 205 | 204 |  |  |  |
| data/imagery/high/5_0.webp | 6442.1 | 6483.7 | 6714.3 | 204 | 203 |  |  |  |
| data/imagery/high/3_3.webp | 5510.9 | 5553.1 | 5847.4 | 203 | 203 |  |  |  |
| data/imagery/high/6_5.webp | 7013.1 | 7055 | 7234.1 | 202 | 202 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/high/6_5.webp | 7013.1 | 7055 | 7234.1 | 202 | 202 |  |  |  |
| data/imagery/high/7_3.webp | 6967.5 | 7009.4 | 7217.8 | 198 | 198 |  |  |  |
| data/imagery/high/2_1.webp | 6963.7 | 7005.2 | 7209.1 | 188 | 187 |  |  |  |
| data/imagery/high/7_0.webp | 6926 | 6967.7 | 7142.9 | 177 | 177 |  |  |  |
| data/imagery/high/7_1.webp | 6794.3 | 6836.2 | 7012.8 | 180 | 180 |  |  |  |
| data/imagery/high/7_2.webp | 6723.6 | 6765.6 | 6967.2 | 180 | 180 |  |  |  |
| data/imagery/high/6_4.webp | 6714.6 | 6756 | 6963.4 | 185 | 185 |  |  |  |
| data/imagery/high/3_0.webp | 6690.6 | 6731.5 | 6925.5 | 184 | 184 |  |  |  |
| data/imagery/high/6_0.webp | 6557.2 | 6599.5 | 6793.9 | 205 | 205 |  |  |  |
| data/imagery/high/4_0.webp | 6464.9 | 6506.9 | 6722.9 | 192 | 192 |  |  |  |
| data/imagery/high/5_0.webp | 6442.1 | 6483.7 | 6714.3 | 204 | 203 |  |  |  |
| data/imagery/high/6_1.webp | 6437.6 | 6478.6 | 6690.3 | 186 | 186 |  |  |  |
| data/imagery/high/6_3.webp | 6343.7 | 6385.9 | 6555.9 | 193 | 193 |  |  |  |
| data/imagery/high/6_2.webp | 6225.2 | 6267.4 | 6464.6 | 184 | 183 |  |  |  |
| data/imagery/high/3_1.webp | 6191.6 | 6232.8 | 6441.7 | 184 | 184 |  |  |  |
| data/imagery/high/5_1.webp | 6192.6 | 6233.7 | 6437.3 | 179 | 179 |  |  |  |
| data/imagery/high/4_1.webp | 6151.7 | 6192.5 | 6343.3 | 170 | 169 |  |  |  |
| data/imagery/high/5_2.webp | 6000.9 | 6043.2 | 6224.7 | 188 | 188 |  |  |  |
| data/imagery/high/2_2.webp | 5884.1 | 5926.6 | 6184.8 | 194 | 194 |  |  |  |
| data/imagery/high/4_2.webp | 5860.8 | 5902.6 | 6167.5 | 186 | 186 |  |  |  |

### Requests gating ready (last to finish before ready at 2670 ms)

Network for the ready path ends at 2536 ms; the remaining 134 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 680.8 | 721.9 | 2536.4 | 3394 | 3394 | 4023 |  | pre-ready |
| data/imagery/overview.webp | 767.1 | 809.3 | 1706.9 | 739 | 739 |  |  | pre-ready |
| data/roads/areas.bin.gz | 681 | 723 | 1681.5 | 763 | 763 | 2108 |  | pre-ready |
| data/buildings/footprints.bin.gz | 680.9 | 722.4 | 1329.7 | 397 | 397 | 600 |  | pre-ready |
| data/roads/roads.json | 681.7 | 724.7 | 1283.1 | 359 | 1966 |  | gzip | pre-ready |
| data/imagery/manifest.json | 700.1 | 766.6 | 766.7 | 1 | 1 |  | gzip | pre-ready |
| data/horizon/ring.bin.gz | 519.7 | 648 | 743.1 | 230 | 229 | 303 |  | pre-ready |
| assets/service-Ca3LZDFA.js | 681.1 | 723.8 | 724 | 0 | 0 |  | gzip | pre-ready |
| data/terrain/height.ff7a94d6.gz | 135.4 | 176.1 | 654.7 | 1112 | 1112 | 3750 |  | pre-ready |
| data/water/ring.bin.gz | 516.8 | 644.1 | 651.9 | 10 | 10 | 1051 |  | pre-ready |
| data/water/mask.bin.gz | 516.8 | 605.3 | 645.1 | 43 | 43 | 1875 |  | pre-ready |
| data/trees/trees.bin.gz | 175.2 | 556.7 | 636.5 | 68 | 68 | 77 |  | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 64 (0) | 9.73 | 9.72 | 9.72 | 2671 | 7234 |
| data/buildings | 3 (3) | 3.79 | 3.79 | 4.62 | 175 | 2536 |
| data/horizon | 6 (2) | 2.74 | 2.74 | 3.26 | 175 | 6126 |
| data/imagery/low-atlas | 4 (0) | 1.84 | 1.84 | 1.84 | 4217 | 5422 |
| data/roads | 4 (4) | 1.17 | 2.89 | 4.24 | 175 | 1682 |
| data/terrain | 2 (2) | 1.11 | 1.11 | 3.75 | 48 | 655 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 767 | 1707 |
| assets (js/css) | 45 (45) | 0.33 | 1.07 | 1.07 | 46 | 724 |
| data/trees | 1 (1) | 0.07 | 0.07 | 0.08 | 175 | 637 |
| data/water | 3 (3) | 0.05 | 0.05 | 2.93 | 175 | 652 |
| data/props | 1 (1) | 0.04 | 0.08 | 0.08 | 175 | 614 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 175 | 603 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 175 | 563 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 700 | 4217 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 44 |

### Longest main-thread tasks (> 50 ms)

88 ms @ 663 · 68 ms @ 4407 · 50 ms @ 1332


## Waterfall — 10mbit (10 Mbit/s down / 2 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 1302, ready 6064

- layers: buildings 4652, roads 2631, terrain 2529, water 71, horizon 70, docks 67, props 67, landmarks 67, trees 35, sky 19, audio 19
- colliders: buildings 1642, props 1499, roads 67, docks 67, trees 60

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 1666.4 | 1711.8 | 6237.2 | 3394 | 3394 | 4023 |  | pre-ready |
| data/terrain/height.ff7a94d6.gz | 144 | 188 | 1636.3 | 1112 | 1112 | 3750 |  | pre-ready |
| data/horizon/ring.webp | 6407 | 6453.1 | 11241.1 | 1045 | 1045 |  |  |  |
| data/roads/areas.bin.gz | 1666.6 | 1714.3 | 4132.3 | 763 | 763 | 2108 |  | pre-ready |
| data/imagery/overview.webp | 1740 | 1785.2 | 4127.6 | 739 | 739 |  |  | pre-ready |
| data/horizon/buildings.bin.gz | 6407.2 | 6454.4 | 9444.8 | 660 | 660 | 1022 |  |  |
| data/imagery/low-atlas/1.webp | 8152.8 | 8637.2 | 11343.2 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 8152.7 | 8526.7 | 11205.2 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 8152.8 | 9112.3 | 11747.6 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 11360.3 | 12046.2 | 14102 | 509 | 508 |  |  |  |
| data/buildings/footprints.bin.gz | 1666.5 | 1713.2 | 3254 | 397 | 397 | 600 |  | pre-ready |
| data/roads/roads.json | 1667.4 | 1716.6 | 3136.2 | 359 | 1966 |  | gzip | pre-ready |
| data/horizon/far.bin.gz | 11360.4 | 11434.4 | 12770 | 292 | 292 | 379 |  |  |
| data/horizon/ring.bin.gz | 702.1 | 924.7 | 1311.1 | 230 | 229 | 303 |  | pre-ready |
| data/imagery/high/3_6.webp | 7490.2 | 7536.7 | 8480 | 206 | 206 |  |  |  |
| data/imagery/high/6_0.webp | 15778.7 | 15822.7 | 16436 | 205 | 205 |  |  |  |
| data/imagery/high/5_5.webp | 12129.3 | 12175.8 | 13070 | 205 | 204 |  |  |  |
| data/imagery/high/5_0.webp | 15571 | 15615.1 | 16223.5 | 204 | 203 |  |  |  |
| data/imagery/high/3_3.webp | 13185.2 | 13230.7 | 14010.7 | 203 | 203 |  |  |  |
| data/imagery/high/1_6.webp | 9089.9 | 10476.6 | 11388.8 | 197 | 197 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/high/7_2.webp | 16270.7 | 16314.8 | 16853.6 | 180 | 180 |  |  |  |
| data/imagery/high/6_4.webp | 16223.8 | 16267.8 | 16818.8 | 185 | 185 |  |  |  |
| data/imagery/high/3_0.webp | 15897.5 | 15941.5 | 16487.6 | 184 | 184 |  |  |  |
| data/imagery/high/6_0.webp | 15778.7 | 15822.7 | 16436 | 205 | 205 |  |  |  |
| data/imagery/high/4_0.webp | 15650.2 | 15695.4 | 16270.3 | 192 | 192 |  |  |  |
| data/imagery/high/5_0.webp | 15571 | 15615.1 | 16223.5 | 204 | 203 |  |  |  |
| data/imagery/high/6_1.webp | 15298.7 | 15342.7 | 15897.2 | 186 | 186 |  |  |  |
| data/imagery/high/6_3.webp | 15159.5 | 15203.5 | 15778.4 | 193 | 193 |  |  |  |
| data/imagery/high/6_2.webp | 15059.9 | 15103.9 | 15649.9 | 184 | 183 |  |  |  |
| data/imagery/high/5_1.webp | 14995 | 15039.2 | 15570.7 | 179 | 179 |  |  |  |
| data/imagery/high/3_1.webp | 14708.3 | 14752.4 | 15298.4 | 184 | 184 |  |  |  |
| data/imagery/high/4_1.webp | 14612.1 | 14656.3 | 15159.2 | 170 | 169 |  |  |  |
| data/imagery/high/5_2.webp | 14455.1 | 14499.1 | 15059.6 | 188 | 188 |  |  |  |
| data/imagery/high/2_2.webp | 14371 | 14415.1 | 14994.7 | 194 | 194 |  |  |  |
| data/imagery/high/4_2.webp | 14108.3 | 14152.4 | 14708 | 186 | 186 |  |  |  |
| data/imagery/high/3_2.webp | 14011 | 14056.3 | 14611.8 | 184 | 183 |  |  |  |
| data/imagery/high/5_3.webp | 13795 | 13840.1 | 14454.8 | 187 | 187 |  |  |  |
| data/imagery/high/2_3.webp | 13720.6 | 13766 | 14370.7 | 177 | 177 |  |  |  |
| data/imagery/high/4_3.webp | 13366.9 | 13413.1 | 14107.9 | 182 | 182 |  |  |  |
| data/horizon/far.webp | 11360.3 | 12046.2 | 14102 | 509 | 508 |  |  |  |

### Requests gating ready (last to finish before ready at 6368 ms)

Network for the ready path ends at 6237 ms; the remaining 130 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 1666.4 | 1711.8 | 6237.2 | 3394 | 3394 | 4023 |  | pre-ready |
| data/roads/areas.bin.gz | 1666.6 | 1714.3 | 4132.3 | 763 | 763 | 2108 |  | pre-ready |
| data/imagery/overview.webp | 1740 | 1785.2 | 4127.6 | 739 | 739 |  |  | pre-ready |
| data/buildings/footprints.bin.gz | 1666.5 | 1713.2 | 3254 | 397 | 397 | 600 |  | pre-ready |
| data/roads/roads.json | 1667.4 | 1716.6 | 3136.2 | 359 | 1966 |  | gzip | pre-ready |
| data/imagery/manifest.json | 1685.9 | 1731 | 1731.3 | 1 | 1 |  | gzip | pre-ready |
| assets/service-Ca3LZDFA.js | 1666.7 | 1715.6 | 1715.7 | 0 | 0 |  | gzip | pre-ready |
| data/terrain/height.ff7a94d6.gz | 144 | 188 | 1636.3 | 1112 | 1112 | 3750 |  | pre-ready |
| data/horizon/ring.bin.gz | 702.1 | 924.7 | 1311.1 | 230 | 229 | 303 |  | pre-ready |
| data/trees/trees.bin.gz | 315.8 | 733.7 | 966.7 | 68 | 68 | 77 |  | pre-ready |
| data/water/mask.bin.gz | 695 | 796.3 | 951.2 | 43 | 43 | 1875 |  | pre-ready |
| data/props/props.json | 315.8 | 759.1 | 903.1 | 36 | 83 |  | gzip | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 59 (0) | 8.31 | 8.30 | 8.30 | 6368 | 16854 |
| data/buildings | 3 (3) | 3.79 | 3.79 | 4.62 | 316 | 6237 |
| data/horizon | 6 (2) | 2.74 | 2.74 | 3.26 | 316 | 14102 |
| data/imagery/low-atlas | 5 (0) | 1.96 | 1.96 | 1.96 | 8153 | 12000 |
| data/roads | 4 (4) | 1.17 | 2.89 | 4.24 | 316 | 4132 |
| data/terrain | 2 (2) | 1.11 | 1.11 | 3.75 | 50 | 1636 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 1740 | 4128 |
| assets (js/css) | 45 (45) | 0.33 | 1.07 | 1.07 | 48 | 1716 |
| data/trees | 1 (1) | 0.07 | 0.07 | 0.08 | 316 | 967 |
| data/water | 3 (3) | 0.05 | 0.05 | 2.93 | 316 | 951 |
| data/props | 1 (1) | 0.04 | 0.08 | 0.08 | 316 | 903 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 316 | 790 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 316 | 751 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 1686 | 8152 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 46 |

### Longest main-thread tasks (> 50 ms)

91 ms @ 1647 · 66 ms @ 11294 · 52 ms @ 3257


## Waterfall — fast (unthrottled (localhost)), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 28, ready 1525

- layers: roads 382, terrain 335, buildings 245, horizon 226, water 224, trees 96, landmarks 46, props 45, docks 27, audio 16, sky 15
- colliders: buildings 154, trees 96, props 81, docks 27, roads 21

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 57.7 | 58.7 | 107.8 | 3394 | 3394 | 4023 |  | pre-ready |
| data/terrain/height.ff7a94d6.gz | 6.1 | 6.8 | 7.4 | 1112 | 1112 | 3750 |  | pre-ready |
| data/horizon/ring.webp | 1600 | 1601.5 | 1602.1 | 1045 | 1045 |  |  |  |
| data/roads/areas.bin.gz | 57.9 | 59.2 | 61.5 | 763 | 763 | 2108 |  | pre-ready |
| data/imagery/overview.webp | 139.5 | 140.2 | 140.6 | 739 | 739 |  |  | pre-ready |
| data/horizon/buildings.bin.gz | 1600.2 | 1602.2 | 1602.7 | 660 | 660 | 1022 |  |  |
| data/imagery/low-atlas/1.webp | 1722.6 | 1725.1 | 1725.2 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/1.webp | 3059.1 | 3060.3 | 3060.5 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 1722.6 | 1724.7 | 1724.9 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/0.webp | 3059.1 | 3059.8 | 3060.1 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 1722.6 | 1725.4 | 1725.6 | 570 | 569 |  |  |  |
| data/imagery/low-atlas/2.webp | 3059.2 | 3060.7 | 3060.9 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 1722.2 | 1723.2 | 1723.4 | 509 | 508 |  |  |  |
| data/buildings/footprints.bin.gz | 57.8 | 58.9 | 59 | 397 | 397 | 600 |  | pre-ready |
| data/roads/roads.json | 58.4 | 59.5 | 61.3 | 359 | 1966 |  | gzip | pre-ready |
| data/horizon/far.bin.gz | 1722.6 | 1726 | 1726.1 | 292 | 292 | 379 |  |  |
| data/horizon/ring.bin.gz | 76.1 | 77 | 77.1 | 230 | 229 | 303 |  | pre-ready |
| data/imagery/high/3_6.webp | 1627.9 | 1629.3 | 1629.4 | 206 | 206 |  |  |  |
| data/imagery/high/6_0.webp | 1739.3 | 1739.9 | 1740 | 205 | 205 |  |  |  |
| data/imagery/high/5_5.webp | 1726.8 | 1727.3 | 1727.5 | 205 | 204 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/low-atlas/3.webp | 3059.2 | 3061.2 | 3061.3 | 118 | 118 |  |  |  |
| data/imagery/low-atlas/2.webp | 3059.2 | 3060.7 | 3060.9 | 570 | 569 |  |  |  |
| data/imagery/low-atlas/1.webp | 3059.1 | 3060.3 | 3060.5 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 3059.1 | 3059.8 | 3060.1 | 572 | 572 |  |  |  |
| data/imagery/manifest.json | 3058 | 3058.6 | 3058.7 | 1 | 1 |  | gzip |  |
| data/imagery/high/6_5.webp | 1745.1 | 1745.9 | 1746.2 | 202 | 202 |  |  |  |
| data/imagery/high/7_3.webp | 1744.6 | 1745.8 | 1746.1 | 198 | 198 |  |  |  |
| data/imagery/high/2_1.webp | 1743.8 | 1745.6 | 1745.6 | 188 | 187 |  |  |  |
| data/imagery/high/7_0.webp | 1743.7 | 1745.2 | 1745.4 | 177 | 177 |  |  |  |
| data/imagery/high/7_1.webp | 1743.7 | 1744.7 | 1745 | 180 | 180 |  |  |  |
| data/imagery/high/7_2.webp | 1743.6 | 1744.3 | 1744.4 | 180 | 180 |  |  |  |
| data/imagery/high/6_4.webp | 1739.6 | 1740.7 | 1740.8 | 185 | 185 |  |  |  |
| data/imagery/high/3_0.webp | 1739.5 | 1740.3 | 1740.4 | 184 | 184 |  |  |  |
| data/imagery/high/6_0.webp | 1739.3 | 1739.9 | 1740 | 205 | 205 |  |  |  |
| data/imagery/high/4_0.webp | 1739 | 1739.7 | 1739.8 | 192 | 192 |  |  |  |
| data/imagery/high/6_1.webp | 1737.6 | 1739.1 | 1739.2 | 186 | 186 |  |  |  |
| data/imagery/high/5_0.webp | 1738.2 | 1738.9 | 1739 | 204 | 203 |  |  |  |
| data/imagery/high/6_2.webp | 1736.9 | 1738.6 | 1738.8 | 184 | 183 |  |  |  |
| data/imagery/high/5_1.webp | 1736.8 | 1738.2 | 1738.6 | 179 | 179 |  |  |  |
| data/imagery/high/6_3.webp | 1737.3 | 1737.9 | 1738.1 | 193 | 193 |  |  |  |

### Requests gating ready (last to finish before ready at 1538 ms)

Network for the ready path ends at 141 ms; the remaining 1398 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/overview.webp | 139.5 | 140.2 | 140.6 | 739 | 739 |  |  | pre-ready |
| data/buildings/buildings.bin.gz | 57.7 | 58.7 | 107.8 | 3394 | 3394 | 4023 |  | pre-ready |
| data/horizon/ring.bin.gz | 76.1 | 77 | 77.1 | 230 | 229 | 303 |  | pre-ready |
| data/water/ring.bin.gz | 75.9 | 76.8 | 76.9 | 10 | 10 | 1051 |  | pre-ready |
| data/water/mask.bin.gz | 75.9 | 76.7 | 76.8 | 43 | 43 | 1875 |  | pre-ready |
| data/imagery/manifest.json | 73.7 | 74.3 | 74.4 | 1 | 1 |  | gzip | pre-ready |
| data/roads/areas.bin.gz | 57.9 | 59.2 | 61.5 | 763 | 763 | 2108 |  | pre-ready |
| data/roads/roads.json | 58.4 | 59.5 | 61.3 | 359 | 1966 |  | gzip | pre-ready |
| assets/service-Ca3LZDFA.js | 58 | 59.4 | 59.5 | 0 | 0 |  | gzip | pre-ready |
| data/buildings/footprints.bin.gz | 57.8 | 58.9 | 59 | 397 | 397 | 600 |  | pre-ready |
| data/landmarks/landmarks.json | 24.5 | 32.3 | 32.4 | 2 | 6 |  | gzip | pre-ready |
| data/props/props.json | 24.5 | 31.7 | 31.9 | 36 | 83 |  | gzip | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 66 (0) | 9.74 | 9.73 | 9.73 | 1547 | 1746 |
| data/buildings | 3 (3) | 3.79 | 3.79 | 4.62 | 24 | 108 |
| data/imagery/low-atlas | 8 (0) | 3.68 | 3.68 | 3.68 | 1723 | 3061 |
| data/horizon | 6 (2) | 2.74 | 2.74 | 3.26 | 24 | 1726 |
| data/roads | 4 (4) | 1.17 | 2.89 | 4.24 | 24 | 62 |
| data/terrain | 2 (2) | 1.11 | 1.11 | 3.75 | 4 | 7 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 140 | 141 |
| assets (js/css) | 45 (45) | 0.33 | 1.07 | 1.07 | 2 | 60 |
| data/trees | 1 (1) | 0.07 | 0.07 | 0.08 | 24 | 32 |
| data/water | 3 (3) | 0.05 | 0.05 | 2.93 | 24 | 77 |
| data/props | 1 (1) | 0.04 | 0.08 | 0.08 | 25 | 32 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 25 | 32 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 25 | 32 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 74 | 3059 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 1 |

### Longest main-thread tasks (> 50 ms)

64 ms @ 1658 · 52 ms @ 1545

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
