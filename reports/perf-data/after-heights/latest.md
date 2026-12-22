# Load-time benchmark

2026-12-22T19:16:29.813Z · Chromium 161.0.8219.4 · GPU (ANGLE Metal) · cold cache, fresh context per run · median of 3 runs
Build: `/tmp/perf-dist-data` · served by tools/static-server.mjs (GitHub Pages-like: gzip text only, no-store)

## Headline (median)

| metric | 25mbit | 10mbit | fast |
|---|---:|---:|---:|
| loading screen painted (FCP) | 0.25 s | 0.40 s | 0.06 s |
| `__game.ready` | 2.67 s | 6.37 s | 0.52 s |
| **first flyover frame** (goal < 20 s) | **2.72 s** | **6.42 s** | **0.56 s** |
| visually complete (requests of first 10 s of flyover done) | 7.24 s | 16.77 s | 2.03 s |
| last byte before ready → ready (main-thread tail) | 0.13 s | 0.14 s | 0.29 s |
| transferred before ready | 7.54 MB (66 req) | 7.54 MB (66 req) | 7.54 MB (66 req) |
| transferred total (to visually complete) | 21.62 MB | 20.32 MB | 23.47 MB |
| decoded total (HTTP) / after app gunzip | 24.11 / 32.33 MB | 22.81 / 31.03 MB | 25.96 / 34.18 MB |
| long tasks before ready (count / ms) | 1 / 84 ms | 2 / 143 ms | 1 / 50 ms |
| long tasks in flyover window (count / ms) | 1 / 67 ms | 1 / 67 ms | 1 / 66 ms |
| flyover frame interval median / p95 / max | 16.7 / 17.6 / 75.2 ms | 16.7 / 17.5 / 116.3 ms | 16.7 / 17.8 / 72.7 ms |
| frames > 50 ms in flyover window | 1 | 2 | 2 |
| render() CPU median / p95 | 1 / 2 ms | 1 / 1.6 ms | 1.1 / 2.2 ms |
| JS heap at ready / after window | 232.9 / 201.7 MB | 227.4 / 164.5 MB | 196.4 / 183.4 MB |
| draw calls / triangles at t=0 flyover frame | 217 / 1.68 M | 217 / 1.68 M | 217 / 1.68 M |

Per-run values (ready / first frame / visually complete):

- 25mbit: 2.67 s / 2.72 s / 7.24 s · 2.67 s / 2.72 s / 7.24 s · 2.67 s / 2.72 s / 7.25 s
- 10mbit: 6.38 s / 6.42 s / 16.86 s · 6.35 s / 6.40 s / 16.75 s · 6.37 s / 6.42 s / 16.77 s
- fast: 0.52 s / 0.56 s / 2.03 s · 1.55 s / 1.61 s / 3.07 s · 0.51 s / 0.55 s / 2.02 s

## Waterfall — 25mbit (25 Mbit/s down / 5 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 456, ready 2508

- layers: buildings 1946, roads 1189, terrain 1181, horizon 109, water 70, docks 68, props 68, landmarks 68, trees 34, sky 19, audio 19
- colliders: buildings 753, props 639, roads 68, docks 68, trees 60

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 673.8 | 714.8 | 2538.4 | 3394 | 3394 | 4023 |  | pre-ready |
| data/terrain/height.ff7a94d6.gz | 136.4 | 177.2 | 652 | 1112 | 1112 | 3750 |  | pre-ready |
| data/horizon/ring.webp | 2721.4 | 2764 | 4370.6 | 1045 | 1045 |  |  |  |
| data/roads/areas.bin.gz | 673.9 | 716.3 | 1685.9 | 763 | 763 | 2108 |  | pre-ready |
| data/imagery/overview.webp | 760.3 | 802.7 | 1707.1 | 739 | 739 |  |  | pre-ready |
| data/horizon/buildings.bin.gz | 2721.6 | 2764.5 | 3845.9 | 660 | 660 | 1022 |  |  |
| data/imagery/low-atlas/1.webp | 4222.3 | 4412.8 | 5437.6 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 4222.2 | 4265 | 5275.9 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 4222.3 | 4416.2 | 5425.6 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 4495.9 | 5428.5 | 6132.2 | 509 | 508 |  |  |  |
| data/buildings/footprints.bin.gz | 673.9 | 715.5 | 1333.2 | 397 | 397 | 600 |  | pre-ready |
| data/roads/roads.json | 674.7 | 717.7 | 1286.6 | 359 | 1966 |  | gzip | pre-ready |
| data/horizon/far.bin.gz | 4496 | 4643.7 | 5178 | 292 | 292 | 379 |  |  |
| data/horizon/ring.bin.gz | 521.2 | 653.9 | 779.2 | 230 | 229 | 303 |  | pre-ready |
| data/imagery/high/3_6.webp | 3860.2 | 3901.6 | 4206.4 | 206 | 206 |  |  |  |
| data/imagery/high/6_0.webp | 6539.2 | 6581.4 | 6772.5 | 205 | 205 |  |  |  |
| data/imagery/high/5_5.webp | 4601.3 | 5018.5 | 5386.2 | 205 | 204 |  |  |  |
| data/imagery/high/5_0.webp | 6453.1 | 6494.5 | 6725.9 | 204 | 203 |  |  |  |
| data/imagery/high/3_3.webp | 5523.6 | 5565.7 | 5863.4 | 203 | 203 |  |  |  |
| data/imagery/high/6_5.webp | 7003.2 | 7045.1 | 7238.6 | 202 | 202 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/high/6_5.webp | 7003.2 | 7045.1 | 7238.6 | 202 | 202 |  |  |  |
| data/imagery/high/7_3.webp | 6980.2 | 7021.6 | 7229 | 198 | 198 |  |  |  |
| data/imagery/high/2_1.webp | 6976.4 | 7017.8 | 7219.9 | 188 | 187 |  |  |  |
| data/imagery/high/7_0.webp | 6941.9 | 6983.2 | 7136.3 | 177 | 177 |  |  |  |
| data/imagery/high/7_1.webp | 6772.9 | 6815.2 | 7002.9 | 180 | 180 |  |  |  |
| data/imagery/high/7_2.webp | 6734.8 | 6776.3 | 6979.8 | 180 | 180 |  |  |  |
| data/imagery/high/6_4.webp | 6726.3 | 6767.7 | 6976 | 185 | 185 |  |  |  |
| data/imagery/high/3_0.webp | 6705.1 | 6746.1 | 6941.5 | 184 | 184 |  |  |  |
| data/imagery/high/6_0.webp | 6539.2 | 6581.4 | 6772.5 | 205 | 205 |  |  |  |
| data/imagery/high/4_0.webp | 6474.8 | 6517.1 | 6734.6 | 192 | 192 |  |  |  |
| data/imagery/high/5_0.webp | 6453.1 | 6494.5 | 6725.9 | 204 | 203 |  |  |  |
| data/imagery/high/6_1.webp | 6449.8 | 6490.8 | 6704.8 | 186 | 186 |  |  |  |
| data/imagery/high/6_3.webp | 6333.5 | 6375.5 | 6538.8 | 193 | 193 |  |  |  |
| data/imagery/high/6_2.webp | 6230.3 | 6272.3 | 6473 | 184 | 183 |  |  |  |
| data/imagery/high/3_1.webp | 6201.7 | 6242.6 | 6452.8 | 184 | 184 |  |  |  |
| data/imagery/high/5_1.webp | 6202.3 | 6243.5 | 6449.5 | 179 | 179 |  |  |  |
| data/imagery/high/4_1.webp | 6155.1 | 6196 | 6333.3 | 170 | 169 |  |  |  |
| data/imagery/high/5_2.webp | 6010.7 | 6053.5 | 6230.1 | 188 | 188 |  |  |  |
| data/imagery/high/2_2.webp | 5883.3 | 5925.8 | 6186.9 | 194 | 194 |  |  |  |
| data/imagery/high/4_2.webp | 5863.7 | 5905.6 | 6172 | 186 | 186 |  |  |  |

### Requests gating ready (last to finish before ready at 2672 ms)

Network for the ready path ends at 2538 ms; the remaining 133 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 673.8 | 714.8 | 2538.4 | 3394 | 3394 | 4023 |  | pre-ready |
| data/imagery/overview.webp | 760.3 | 802.7 | 1707.1 | 739 | 739 |  |  | pre-ready |
| data/roads/areas.bin.gz | 673.9 | 716.3 | 1685.9 | 763 | 763 | 2108 |  | pre-ready |
| data/buildings/roofways.json | 1384.7 | 1426.7 | 1426.8 | 1 | 1 |  | gzip | pre-ready |
| data/buildings/footprints.bin.gz | 673.9 | 715.5 | 1333.2 | 397 | 397 | 600 |  | pre-ready |
| data/roads/roads.json | 674.7 | 717.7 | 1286.6 | 359 | 1966 |  | gzip | pre-ready |
| data/horizon/ring.bin.gz | 521.2 | 653.9 | 779.2 | 230 | 229 | 303 |  | pre-ready |
| data/imagery/manifest.json | 693.1 | 759.5 | 759.7 | 1 | 1 |  | gzip | pre-ready |
| assets/service-Ca3LZDFA.js | 674.1 | 716.9 | 717 | 0 | 0 |  | gzip | pre-ready |
| data/terrain/height.ff7a94d6.gz | 136.4 | 177.2 | 652 | 1112 | 1112 | 3750 |  | pre-ready |
| data/water/mask.bin.gz | 517.8 | 603.5 | 648.6 | 43 | 43 | 1875 |  | pre-ready |
| data/trees/trees.bin.gz | 175.5 | 557.8 | 642.4 | 68 | 68 | 77 |  | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 64 (0) | 9.73 | 9.72 | 9.72 | 2673 | 7239 |
| data/buildings | 3 (3) | 3.79 | 3.79 | 4.62 | 674 | 2538 |
| data/horizon | 6 (2) | 2.74 | 2.74 | 3.26 | 175 | 6132 |
| data/imagery/low-atlas | 4 (0) | 1.84 | 1.84 | 1.84 | 4222 | 5438 |
| data/roads | 4 (4) | 1.17 | 2.89 | 4.24 | 175 | 1686 |
| data/terrain | 2 (2) | 1.11 | 1.11 | 3.75 | 49 | 652 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 760 | 1707 |
| assets (js/css) | 45 (45) | 0.33 | 1.06 | 1.06 | 47 | 717 |
| data/trees | 1 (1) | 0.07 | 0.07 | 0.08 | 176 | 642 |
| data/water | 3 (3) | 0.05 | 0.05 | 2.93 | 175 | 649 |
| data/props | 1 (1) | 0.04 | 0.08 | 0.08 | 176 | 613 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 176 | 569 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 176 | 561 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 693 | 4222 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 45 |

### Longest main-thread tasks (> 50 ms)

84 ms @ 659 · 67 ms @ 4429


## Waterfall — 10mbit (10 Mbit/s down / 2 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 1289, ready 6064

- layers: buildings 4660, roads 2651, terrain 2550, water 69, horizon 68, docks 65, props 65, landmarks 65, trees 34, sky 18, audio 18
- colliders: buildings 1691, props 1502, roads 65, docks 65, trees 58

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 1662 | 1706.9 | 6233.5 | 3394 | 3394 | 4023 |  | pre-ready |
| data/terrain/height.ff7a94d6.gz | 145.3 | 189 | 1635.1 | 1112 | 1112 | 3750 |  | pre-ready |
| data/horizon/ring.webp | 6418.6 | 6464.9 | 11255.5 | 1045 | 1045 |  |  |  |
| data/roads/areas.bin.gz | 1662.2 | 1709.4 | 4128.6 | 763 | 763 | 2108 |  | pre-ready |
| data/imagery/overview.webp | 1733.6 | 1779 | 4122.7 | 739 | 739 |  |  | pre-ready |
| data/horizon/buildings.bin.gz | 6418.8 | 6466.4 | 9463.9 | 660 | 660 | 1022 |  |  |
| data/imagery/low-atlas/1.webp | 8166.1 | 8538.4 | 11253.1 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 8166 | 8280.7 | 10959.1 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 8166.1 | 8641.9 | 11292.6 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 11381.3 | 11428.3 | 13620.7 | 509 | 508 |  |  |  |
| data/buildings/footprints.bin.gz | 1662.1 | 1708.3 | 3249.2 | 397 | 397 | 600 |  | pre-ready |
| data/roads/roads.json | 1662.9 | 1711.9 | 3131.5 | 359 | 1966 |  | gzip | pre-ready |
| data/horizon/far.bin.gz | 11381.4 | 11629.8 | 12974 | 292 | 292 | 379 |  |  |
| data/horizon/ring.bin.gz | 709 | 908.9 | 1309.9 | 230 | 229 | 303 |  | pre-ready |
| data/imagery/high/3_6.webp | 7500.9 | 7547.4 | 8491.9 | 206 | 206 |  |  |  |
| data/imagery/high/6_0.webp | 15892.7 | 15937.8 | 16549.9 | 205 | 205 |  |  |  |
| data/imagery/high/5_5.webp | 12128.2 | 12175.8 | 13099.9 | 205 | 204 |  |  |  |
| data/imagery/high/5_0.webp | 15485.9 | 15529.8 | 16138.3 | 204 | 203 |  |  |  |
| data/imagery/high/3_3.webp | 13510.7 | 13555.8 | 14176.3 | 203 | 203 |  |  |  |
| data/imagery/high/1_6.webp | 10418.3 | 10710.7 | 11583.1 | 197 | 197 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/high/7_2.webp | 16191.4 | 16235.4 | 16764.7 | 180 | 180 |  |  |  |
| data/imagery/high/6_4.webp | 16138.6 | 16182.6 | 16725 | 185 | 185 |  |  |  |
| data/imagery/high/3_0.webp | 15965.8 | 16011.1 | 16565.5 | 184 | 184 |  |  |  |
| data/imagery/high/6_0.webp | 15892.7 | 15937.8 | 16549.9 | 205 | 205 |  |  |  |
| data/imagery/high/4_0.webp | 15572.2 | 15616.2 | 16191.1 | 192 | 192 |  |  |  |
| data/imagery/high/5_0.webp | 15485.9 | 15529.8 | 16138.3 | 204 | 203 |  |  |  |
| data/imagery/high/6_1.webp | 15366.9 | 15411.1 | 15965.5 | 186 | 186 |  |  |  |
| data/imagery/high/6_3.webp | 15273.4 | 15317.4 | 15892.3 | 193 | 193 |  |  |  |
| data/imagery/high/6_2.webp | 14980.7 | 15025.8 | 15571.9 | 184 | 183 |  |  |  |
| data/imagery/high/5_1.webp | 14908.7 | 14953.9 | 15485.5 | 179 | 179 |  |  |  |
| data/imagery/high/3_1.webp | 14778 | 14823 | 15366.6 | 184 | 184 |  |  |  |
| data/imagery/high/4_1.webp | 14725.2 | 14770.3 | 15273.1 | 170 | 169 |  |  |  |
| data/imagery/high/5_2.webp | 14374.8 | 14419.9 | 14980.3 | 188 | 188 |  |  |  |
| data/imagery/high/2_2.webp | 14288.1 | 14332.3 | 14908.3 | 194 | 194 |  |  |  |
| data/imagery/high/4_2.webp | 14176.7 | 14221.8 | 14777.6 | 186 | 186 |  |  |  |
| data/imagery/high/3_2.webp | 14133.4 | 14178.6 | 14724.7 | 184 | 183 |  |  |  |
| data/imagery/high/5_3.webp | 13774.6 | 13818.4 | 14374.2 | 187 | 187 |  |  |  |
| data/imagery/high/2_3.webp | 13719.5 | 13763.5 | 14287.8 | 177 | 177 |  |  |  |
| data/imagery/high/3_3.webp | 13510.7 | 13555.8 | 14176.3 | 203 | 203 |  |  |  |
| data/imagery/high/4_3.webp | 13522.6 | 13567.8 | 14133 | 182 | 182 |  |  |  |

### Requests gating ready (last to finish before ready at 6373 ms)

Network for the ready path ends at 6234 ms; the remaining 139 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 1662 | 1706.9 | 6233.5 | 3394 | 3394 | 4023 |  | pre-ready |
| data/roads/areas.bin.gz | 1662.2 | 1709.4 | 4128.6 | 763 | 763 | 2108 |  | pre-ready |
| data/imagery/overview.webp | 1733.6 | 1779 | 4122.7 | 739 | 739 |  |  | pre-ready |
| data/buildings/roofways.json | 3309.3 | 3353.4 | 3353.6 | 1 | 1 |  | gzip | pre-ready |
| data/buildings/footprints.bin.gz | 1662.1 | 1708.3 | 3249.2 | 397 | 397 | 600 |  | pre-ready |
| data/roads/roads.json | 1662.9 | 1711.9 | 3131.5 | 359 | 1966 |  | gzip | pre-ready |
| data/imagery/manifest.json | 1680.6 | 1726.3 | 1726.5 | 1 | 1 |  | gzip | pre-ready |
| assets/service-Ca3LZDFA.js | 1662.3 | 1710.7 | 1710.7 | 0 | 0 |  | gzip | pre-ready |
| data/terrain/height.ff7a94d6.gz | 145.3 | 189 | 1635.1 | 1112 | 1112 | 3750 |  | pre-ready |
| data/horizon/ring.bin.gz | 709 | 908.9 | 1309.9 | 230 | 229 | 303 |  | pre-ready |
| data/trees/trees.bin.gz | 324.7 | 742 | 982.3 | 68 | 68 | 77 |  | pre-ready |
| data/water/mask.bin.gz | 701.9 | 796.3 | 958.2 | 43 | 43 | 1875 |  | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 58 (0) | 8.31 | 8.30 | 8.30 | 6374 | 16765 |
| data/buildings | 3 (3) | 3.79 | 3.79 | 4.62 | 1662 | 6234 |
| data/horizon | 6 (2) | 2.74 | 2.74 | 3.26 | 325 | 13621 |
| data/imagery/low-atlas | 5 (0) | 1.96 | 1.96 | 1.96 | 8166 | 11853 |
| data/roads | 4 (4) | 1.17 | 2.89 | 4.24 | 325 | 4129 |
| data/terrain | 2 (2) | 1.11 | 1.11 | 3.75 | 51 | 1635 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 1734 | 4123 |
| assets (js/css) | 45 (45) | 0.33 | 1.06 | 1.06 | 49 | 1711 |
| data/trees | 1 (1) | 0.07 | 0.07 | 0.08 | 325 | 982 |
| data/water | 3 (3) | 0.05 | 0.05 | 2.93 | 325 | 958 |
| data/props | 1 (1) | 0.04 | 0.08 | 0.08 | 325 | 900 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 325 | 774 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 325 | 751 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 1681 | 8166 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 47 |

### Longest main-thread tasks (> 50 ms)

87 ms @ 1644 · 67 ms @ 11314 · 56 ms @ 3253


## Waterfall — fast (unthrottled (localhost)), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 31, ready 506

- layers: roads 410, terrain 359, buildings 255, horizon 237, water 236, trees 101, landmarks 49, props 48, docks 29, sky 16, audio 16
- colliders: buildings 273, trees 101, props 85, docks 29, roads 23

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 60.5 | 61.6 | 113.9 | 3394 | 3394 | 4023 |  | pre-ready |
| data/terrain/height.ff7a94d6.gz | 7.3 | 8.1 | 8.6 | 1112 | 1112 | 3750 |  | pre-ready |
| data/horizon/ring.webp | 564.2 | 565.6 | 565.9 | 1045 | 1045 |  |  |  |
| data/roads/areas.bin.gz | 60.6 | 62.3 | 64.7 | 763 | 763 | 2108 |  | pre-ready |
| data/imagery/overview.webp | 146.8 | 147.7 | 148.2 | 739 | 739 |  |  | pre-ready |
| data/horizon/buildings.bin.gz | 564.3 | 567.3 | 567.7 | 660 | 660 | 1022 |  |  |
| data/imagery/low-atlas/1.webp | 689.5 | 691.7 | 691.9 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/1.webp | 2030.7 | 2032.2 | 2032.8 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 689.5 | 691.4 | 691.6 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/0.webp | 2030.7 | 2031.3 | 2031.7 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 689.6 | 692.2 | 692.4 | 570 | 569 |  |  |  |
| data/imagery/low-atlas/2.webp | 2030.8 | 2032.8 | 2033.2 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 689.2 | 690.1 | 690.3 | 509 | 508 |  |  |  |
| data/buildings/footprints.bin.gz | 60.6 | 62 | 62.1 | 397 | 397 | 600 |  | pre-ready |
| data/roads/roads.json | 61.1 | 62.6 | 64.5 | 359 | 1966 |  | gzip | pre-ready |
| data/horizon/far.bin.gz | 689.5 | 693.2 | 693.3 | 292 | 292 | 379 |  |  |
| data/horizon/ring.bin.gz | 79.7 | 81.4 | 81.7 | 230 | 229 | 303 |  | pre-ready |
| data/imagery/high/3_6.webp | 593.2 | 593.8 | 593.9 | 206 | 206 |  |  |  |
| data/imagery/high/6_0.webp | 710.4 | 711.1 | 711.2 | 205 | 205 |  |  |  |
| data/imagery/high/5_5.webp | 692.8 | 695.3 | 695.6 | 205 | 204 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/low-atlas/3.webp | 2030.8 | 2033.3 | 2033.5 | 118 | 118 |  |  |  |
| data/imagery/low-atlas/2.webp | 2030.8 | 2032.8 | 2033.2 | 570 | 569 |  |  |  |
| data/imagery/low-atlas/1.webp | 2030.7 | 2032.2 | 2032.8 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 2030.7 | 2031.3 | 2031.7 | 572 | 572 |  |  |  |
| data/imagery/manifest.json | 2029.6 | 2030.2 | 2030.4 | 1 | 1 |  | gzip |  |
| data/imagery/high/6_5.webp | 713.1 | 714 | 714.1 | 202 | 202 |  |  |  |
| data/imagery/high/7_3.webp | 712.7 | 713.5 | 713.6 | 198 | 198 |  |  |  |
| data/imagery/high/2_1.webp | 712.3 | 713.2 | 713.5 | 188 | 187 |  |  |  |
| data/imagery/high/7_0.webp | 711.8 | 712.9 | 713 | 177 | 177 |  |  |  |
| data/imagery/high/7_1.webp | 711.4 | 712.7 | 712.9 | 180 | 180 |  |  |  |
| data/imagery/high/7_2.webp | 710.6 | 712.2 | 712.4 | 180 | 180 |  |  |  |
| data/imagery/high/6_4.webp | 710.5 | 712 | 712.1 | 185 | 185 |  |  |  |
| data/imagery/high/3_0.webp | 710.4 | 711.6 | 711.7 | 184 | 184 |  |  |  |
| data/imagery/high/6_0.webp | 710.4 | 711.1 | 711.2 | 205 | 205 |  |  |  |
| data/imagery/high/5_0.webp | 706.5 | 708.4 | 708.5 | 204 | 203 |  |  |  |
| data/imagery/high/6_1.webp | 706.3 | 708.1 | 708.2 | 186 | 186 |  |  |  |
| data/imagery/high/4_0.webp | 707 | 707.7 | 707.8 | 192 | 192 |  |  |  |
| data/imagery/high/6_3.webp | 705.9 | 707.1 | 707.2 | 193 | 193 |  |  |  |
| data/imagery/high/6_2.webp | 705.8 | 706.7 | 706.8 | 184 | 183 |  |  |  |
| data/imagery/high/5_1.webp | 705.4 | 706.2 | 706.3 | 179 | 179 |  |  |  |

### Requests gating ready (last to finish before ready at 521 ms)

Network for the ready path ends at 227 ms; the remaining 293 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/roofways.json | 226.7 | 227.3 | 227.4 | 1 | 1 |  | gzip | pre-ready |
| data/imagery/overview.webp | 146.8 | 147.7 | 148.2 | 739 | 739 |  |  | pre-ready |
| data/buildings/buildings.bin.gz | 60.5 | 61.6 | 113.9 | 3394 | 3394 | 4023 |  | pre-ready |
| data/horizon/ring.bin.gz | 79.7 | 81.4 | 81.7 | 230 | 229 | 303 |  | pre-ready |
| data/water/ring.bin.gz | 79.5 | 81.1 | 81.3 | 10 | 10 | 1051 |  | pre-ready |
| data/water/mask.bin.gz | 79.5 | 80.7 | 80.9 | 43 | 43 | 1875 |  | pre-ready |
| data/imagery/manifest.json | 77 | 77.6 | 77.7 | 1 | 1 |  | gzip | pre-ready |
| data/roads/areas.bin.gz | 60.6 | 62.3 | 64.7 | 763 | 763 | 2108 |  | pre-ready |
| data/roads/roads.json | 61.1 | 62.6 | 64.5 | 359 | 1966 |  | gzip | pre-ready |
| assets/service-Ca3LZDFA.js | 60.7 | 62.4 | 62.5 | 0 | 0 |  | gzip | pre-ready |
| data/buildings/footprints.bin.gz | 60.6 | 62 | 62.1 | 397 | 397 | 600 |  | pre-ready |
| data/landmarks/landmarks.json | 25.5 | 34 | 34 | 2 | 6 |  | gzip | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 66 (0) | 9.74 | 9.73 | 9.73 | 522 | 714 |
| data/buildings | 3 (3) | 3.79 | 3.79 | 4.62 | 61 | 227 |
| data/imagery/low-atlas | 8 (0) | 3.68 | 3.68 | 3.68 | 690 | 2034 |
| data/horizon | 6 (2) | 2.74 | 2.74 | 3.26 | 25 | 693 |
| data/roads | 4 (4) | 1.17 | 2.89 | 4.24 | 25 | 65 |
| data/terrain | 2 (2) | 1.11 | 1.11 | 3.75 | 4 | 9 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 147 | 148 |
| assets (js/css) | 45 (45) | 0.33 | 1.06 | 1.06 | 3 | 63 |
| data/trees | 1 (1) | 0.07 | 0.07 | 0.08 | 25 | 34 |
| data/water | 3 (3) | 0.05 | 0.05 | 2.93 | 25 | 81 |
| data/props | 1 (1) | 0.04 | 0.08 | 0.08 | 26 | 34 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 26 | 34 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 25 | 34 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 77 | 2030 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 1 |

### Longest main-thread tasks (> 50 ms)

66 ms @ 623 · 50 ms @ 176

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
