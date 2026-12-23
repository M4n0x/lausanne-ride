# Load-time benchmark

2026-12-23T07:46:04.046Z · Chromium 161.0.8219.4 · GPU (ANGLE Metal) · cold cache, fresh context per run · median of 1 runs
Build: `/tmp/ca-qa6` · served by tools/static-server.mjs (GitHub Pages-like: gzip text only, no-store)

## Headline (median)

| metric | 25mbit | 10mbit |
|---|---:|---:|
| loading screen painted (FCP) | 0.26 s | 0.42 s |
| `__game.ready` | 4.98 s | 11.46 s |
| **first flyover frame** (goal < 20 s) | **5.12 s** | **11.59 s** |
| visually complete (requests of first 10 s of flyover done) | — | 29.33 s |
| last byte before ready → ready (main-thread tail) | 0.29 s | 0.31 s |
| transferred before ready | 13.57 MB (187 req) | 13.57 MB (187 req) |
| transferred total (to visually complete) | 36.88 MB | 35.73 MB |
| decoded total (HTTP) / after app gunzip | 42.87 / 72.25 MB | 41.74 / 62.13 MB |
| long tasks before ready (count / ms) | 6 / 496 ms | 6 / 807 ms |
| long tasks in flyover window (count / ms) | 6 / 348 ms | 4 / 229 ms |
| flyover frame interval median / p95 / max | 16.6 / 25 / 86.4 ms | 16.6 / 23.8 / 78.4 ms |
| frames > 50 ms in flyover window | 7 | 5 |
| render() CPU median / p95 | 0 / 0.1 ms | 0 / 0.1 ms |
| JS heap at ready / after window | 1136.1 / 980.6 MB | 1145.5 / 1204.8 MB |
| draw calls / triangles at t=0 flyover frame | 1 / 0.00 M | 1 / 0.00 M |

Per-run values (ready / first frame / visually complete):

- 25mbit: 4.98 s / 5.12 s / —
- 10mbit: 11.46 s / 11.59 s / 29.33 s

## Waterfall — 25mbit (25 Mbit/s down / 5 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 519, ready 4807

- layers: buildings 4082, roads 2537, terrain 2476, water 1392, horizon 1133, hero-lakeside 989, hero-stfrancois 977, hero-flon 950, hero-palud 862, clouds 853, trees 789, walls 659, hero-gare 596, hero-ouchy 587, heroes 560, props 453, landmarks 336, docks 219, boats 135, sky 132, rail 35, metro 35, traffic 35, people 35, grass 35, signs 35, audio 35
- colliders: props 1127, buildings 1096, trees 789, hero-lakeside 689, hero-flon 687, hero-palud 664, walls 659, hero-stfrancois 633, hero-gare 596, hero-ouchy 576, rail 561, heroes 560, roads 322, docks 219, traffic 63, metro 63

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 749.1 | 1161 | 4666 | 4346 | 4345 | 5215 |  | pre-ready |
| data/terrain/height.afa11979.gz | 154.8 | 199 | 716.5 | 1115 | 1115 | 3750 |  | pre-ready |
| data/roads/areas.bin.gz | 749.3 | 1176.3 | 2731.5 | 1049 | 1049 | 2799 |  | pre-ready |
| data/horizon/ring.webp | 5166.6 | 5629.2 | 7277.6 | 1045 | 1045 |  |  |  |
| data/horizon/buildings.bin.gz | 5166.8 | 5630.6 | 6794.3 | 748 | 748 | 1047 |  |  |
| data/imagery/overview.webp | 1439.5 | 1928.4 | 3140 | 739 | 739 |  |  | pre-ready |
| data/signs/atlas.webp | 5463.4 | 5750.7 | 6858 | 687 | 687 |  |  |  |
| data/buildings/details.bin.gz | 6994.8 | 7279 | 8272.2 | 594 | 594 | 1416 |  |  |
| data/materials/trees-foliage/albedo.webp | 5545.2 | 8309.1 | 9197.6 | 583 | 583 |  |  |  |
| data/imagery/low-atlas/1.webp | 6811.3 | 6917.1 | 7946.2 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 6811.2 | 6900.3 | 7918.4 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 6811.3 | 7150.8 | 8155 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 7390.8 | 9989.6 | 10769.1 | 509 | 508 |  |  |  |
| data/grass/mask.bin.gz | 5622 | 8314.8 | 8994.6 | 388 | 388 | 9375 |  |  |
| data/grass/mask.bin.gz | 9093.1 | 10593.4 | 11224.6 | 388 | 388 | 9375 |  |  |
| data/buildings/footprints.bin.gz | 749.2 | 1172.4 | 1804.6 | 385 | 385 | 580 |  | pre-ready |
| data/materials/facade-plaster/normal.webp | 1879.5 | 2948.4 | 3499 | 363 | 363 |  |  | pre-ready |
| data/roads/roads.json | 749.9 | 1197.8 | 1806.9 | 359 | 1966 |  | gzip | pre-ready |
| data/roads/roads.json | 11279.2 | 11321.6 | 11825.4 | 359 | 1966 |  | gzip |  |
| data/people/people.bin.gz | 4983.4 | 5033.7 | 5591.8 | 356 | 356 | 776 |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/high/5_10.webp | 38134.4 | 38182.8 | 38184.3 | 5 | 5 |  |  |  |
| data/imagery/high/5_9.webp | 36084.6 | 36132.7 | 36162.6 | 93 | 93 |  |  |  |
| data/imagery/high/5_8.webp | 34784.8 | 34834.3 | 34894.4 | 189 | 188 |  |  |  |
| data/imagery/high/6_9.webp | 12356.4 | 12397.7 | 12475 | 152 | 152 |  |  |  |
| data/imagery/high/6_8.webp | 12254.8 | 12296.9 | 12451.5 | 185 | 185 |  |  |  |
| data/imagery/high/6_7.webp | 12188.4 | 12230.2 | 12407.4 | 180 | 180 |  |  |  |
| data/imagery/high/6_6.webp | 12099.5 | 12141.5 | 12364.6 | 199 | 199 |  |  |  |
| data/imagery/high/6_5.webp | 12088.4 | 12129.9 | 12356 | 202 | 202 |  |  |  |
| data/imagery/high/7_4.webp | 12027.5 | 12069.4 | 12254.6 | 185 | 185 |  |  |  |
| data/imagery/high/3_0.webp | 11959.9 | 12001.7 | 12185.1 | 184 | 184 |  |  |  |
| data/imagery/high/7_0.webp | 11861.2 | 11903.3 | 12099.2 | 177 | 177 |  |  |  |
| data/imagery/high/6_0.webp | 11824 | 11865.4 | 12087.2 | 205 | 205 |  |  |  |
| data/imagery/high/7_1.webp | 11802.9 | 11843.8 | 12027.2 | 180 | 180 |  |  |  |
| data/imagery/high/7_3.webp | 11722.7 | 11765.1 | 11959.6 | 198 | 198 |  |  |  |
| data/imagery/high/7_2.webp | 11536.8 | 11579.3 | 11836.1 | 180 | 180 |  |  |  |
| data/roads/roads.json | 11279.2 | 11321.6 | 11825.4 | 359 | 1966 |  | gzip |  |
| data/imagery/high/6_4.webp | 11508.5 | 11550.6 | 11823.7 | 185 | 185 |  |  |  |
| data/imagery/high/4_0.webp | 11481.8 | 11523.6 | 11801.6 | 192 | 192 |  |  |  |
| data/imagery/high/5_0.webp | 11390.1 | 11432.5 | 11722.4 | 204 | 203 |  |  |  |
| data/imagery/high/6_1.webp | 11244.4 | 11286.5 | 11536.6 | 186 | 186 |  |  |  |

### Requests gating ready (last to finish before ready at 4979 ms)

Network for the ready path ends at 4685 ms; the remaining 293 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/materials/ground-grass/albedo.webp | 4451.1 | 4492.5 | 4685.2 | 263 | 263 |  |  | pre-ready |
| data/buildings/buildings.bin.gz | 749.1 | 1161 | 4666 | 4346 | 4345 | 5215 |  | pre-ready |
| data/materials/ground-grass/normal.webp | 4451.2 | 4493.3 | 4588.7 | 84 | 84 |  |  | pre-ready |
| data/materials/ground-grass/orm.webp | 4451.4 | 4494.1 | 4557.5 | 51 | 50 |  |  | pre-ready |
| data/materials/ground-grass/source.json | 4408.4 | 4449.9 | 4450.4 | 1 | 0 |  | gzip | pre-ready |
| data/materials/ground-gravel/albedo.webp | 1931.5 | 3623.4 | 3769.2 | 164 | 164 |  |  | pre-ready |
| data/materials/ground-gravel/normal.webp | 1931.6 | 3634.4 | 3731.8 | 89 | 89 |  |  | pre-ready |
| data/materials/ground-gravel/orm.webp | 1931.6 | 3643.5 | 3691.5 | 39 | 38 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/normal.webp | 1902.8 | 3550.2 | 3618.5 | 56 | 55 |  |  | pre-ready |
| data/materials/road-granite/albedo.webp | 1898.9 | 3501.9 | 3606.5 | 93 | 92 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/orm.webp | 1902.8 | 3575.8 | 3601.7 | 17 | 17 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/albedo.webp | 1902.8 | 3546.5 | 3593.1 | 29 | 29 |  |  | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 69 (0) | 10.43 | 10.41 | 10.41 | 4990 | 38184 |
| data/materials | 120 (59) | 8.32 | 8.29 | 8.29 | 1310 | 10964 |
| data/buildings | 5 (3) | 5.37 | 5.37 | 7.27 | 189 | 8272 |
| data/horizon | 6 (2) | 2.84 | 2.84 | 3.30 | 189 | 10769 |
| data/roads | 7 (6) | 2.05 | 5.39 | 7.58 | 189 | 11825 |
| data/imagery/low-atlas | 4 (0) | 1.84 | 1.84 | 1.84 | 6811 | 8155 |
| data/terrain | 3 (2) | 1.12 | 1.12 | 3.76 | 47 | 9093 |
| data/signs | 3 (0) | 0.84 | 0.90 | 1.12 | 4984 | 6858 |
| data/grass | 5 (0) | 0.82 | 0.82 | 18.80 | 5121 | 11225 |
| assets (js/css) | 91 (89) | 0.78 | 2.19 | 2.19 | 45 | 9050 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 1440 | 3140 |
| data/water | 7 (6) | 0.42 | 0.42 | 3.61 | 189 | 5572 |
| data/people | 1 (0) | 0.36 | 0.36 | 0.78 | 4983 | 5592 |
| data/trees | 1 (1) | 0.21 | 0.21 | 0.22 | 189 | 1114 |
| data/traffic | 6 (2) | 0.18 | 0.53 | 0.53 | 189 | 5549 |
| data/props | 2 (1) | 0.12 | 0.28 | 0.28 | 189 | 5590 |
| data/hero-ouchy | 1 (1) | 0.11 | 0.42 | 0.42 | 189 | 1160 |
| data/rail | 2 (1) | 0.08 | 0.11 | 0.29 | 189 | 5146 |
| data/walls | 1 (1) | 0.07 | 0.07 | 0.26 | 189 | 1031 |
| data/metro | 2 (1) | 0.06 | 0.17 | 0.17 | 189 | 5667 |
| data/hero-stfrancois | 1 (1) | 0.04 | 0.19 | 0.19 | 189 | 1132 |
| data/hero-flon | 2 (2) | 0.03 | 0.03 | 0.03 | 189 | 1155 |
| data/hero-gare | 1 (1) | 0.01 | 0.06 | 0.06 | 189 | 1093 |
| data/boats | 1 (0) | 0.01 | 0.04 | 0.04 | 4984 | 5061 |
| data/hero-palud | 1 (1) | 0.01 | 0.03 | 0.03 | 189 | 1098 |
| data/heroes | 1 (1) | 0.01 | 0.02 | 0.02 | 189 | 998 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 189 | 951 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 189 | 975 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 44 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 785 | 6805 |
| data/hero-lakeside | 1 (1) | 0.00 | 0.00 | 0.00 | 189 | 1156 |

### Longest main-thread tasks (> 50 ms)

167 ms @ 4987 · 116 ms @ 1087 · 105 ms @ 4836 · 93 ms @ 978 · 73 ms @ 5252 · 72 ms @ 4760 · 62 ms @ 7328 · 58 ms @ 5181 · 56 ms @ 729 · 54 ms @ 3172 · 52 ms @ 5357 · 52 ms @ 5410

Errors: `visually complete: 1 requests still pending after settle timeout`


## Waterfall — 10mbit (10 Mbit/s down / 2 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 2095, ready 11141

- layers: buildings 8836, roads 5200, terrain 4534, water 1463, clouds 974, sky 890, hero-lakeside 826, hero-stfrancois 822, hero-flon 757, hero-palud 641, hero-ouchy 439, horizon 433, hero-gare 424, docks 420, props 420, walls 420, landmarks 420, heroes 420, trees 103, boats 39, rail 39, metro 39, traffic 39, people 39, grass 39, signs 39, audio 39
- colliders: buildings 1704, props 1577, hero-palud 425, hero-flon 425, hero-lakeside 425, roads 424, docks 424, walls 424, heroes 424, rail 424, hero-ouchy 424, hero-gare 424, hero-stfrancois 424, trees 414, traffic 39, metro 39

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 2480.7 | 2531.4 | 11151.5 | 4346 | 4345 | 5215 |  | pre-ready |
| data/terrain/height.afa11979.gz | 189.8 | 232.6 | 2444.3 | 1115 | 1115 | 3750 |  | pre-ready |
| data/roads/areas.bin.gz | 2480.8 | 2534.1 | 7157.8 | 1049 | 1049 | 2799 |  | pre-ready |
| data/horizon/ring.webp | 11630.5 | 12821.4 | 17422.6 | 1045 | 1045 |  |  |  |
| data/horizon/buildings.bin.gz | 11630.6 | 12851.7 | 16167.4 | 748 | 748 | 1047 |  |  |
| data/imagery/overview.webp | 3089.5 | 3554.2 | 6907.3 | 739 | 739 |  |  | pre-ready |
| data/signs/atlas.webp | 12120.1 | 17291.8 | 20466.9 | 687 | 687 |  |  |  |
| data/buildings/details.bin.gz | 13471.4 | 16097.8 | 18758.2 | 594 | 594 | 1416 |  |  |
| data/materials/trees-foliage/albedo.webp | 12733.2 | 19370.4 | 22024.6 | 583 | 583 |  |  |  |
| data/imagery/low-atlas/1.webp | 13168 | 13690.6 | 16417 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 13167.9 | 13259.8 | 15965.8 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 13168 | 13804.7 | 16466.2 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 17539.4 | 27771.4 | 29330.2 | 509 | 508 |  |  |  |
| data/grass/mask.bin.gz | 12801.7 | 19414.6 | 21211.1 | 388 | 388 | 9375 |  |  |
| data/buildings/footprints.bin.gz | 2480.8 | 2533.2 | 4133.8 | 385 | 385 | 580 |  | pre-ready |
| data/materials/facade-plaster/normal.webp | 3379.7 | 6805 | 8349 | 363 | 363 |  |  | pre-ready |
| data/roads/roads.json | 2481.5 | 2536.2 | 4024.6 | 359 | 1966 |  | gzip | pre-ready |
| data/roads/roads.json | 21310.6 | 21410.2 | 23003.7 | 359 | 1966 |  | gzip |  |
| data/people/people.bin.gz | 11460 | 11509 | 13005.4 | 356 | 356 | 776 |  |  |
| data/horizon/far.bin.gz | 17539.4 | 17612.2 | 19263.4 | 354 | 354 | 451 |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/horizon/far.webp | 17539.4 | 27771.4 | 29330.2 | 509 | 508 |  |  |  |
| data/imagery/high/6_9.webp | 28878.3 | 28922.2 | 29243.8 | 152 | 152 |  |  |  |
| data/imagery/high/6_8.webp | 26670.6 | 28432.6 | 29127.5 | 185 | 185 |  |  |  |
| data/materials/ground-asphalt/albedo.webp | 16567.8 | 27545.7 | 28983.4 | 322 | 322 |  |  |  |
| data/imagery/high/6_6.webp | 26368.9 | 27994.6 | 28917.5 | 199 | 199 |  |  |  |
| data/imagery/high/6_5.webp | 26034.3 | 27951.5 | 28889.9 | 202 | 202 |  |  |  |
| data/imagery/high/6_7.webp | 26582.6 | 28029.4 | 28877.9 | 180 | 180 |  |  |  |
| data/materials/ground-forest/albedo.webp | 16553.9 | 26981.8 | 28385.8 | 320 | 319 |  |  |  |
| data/materials/ground-concrete/albedo.webp | 16557.8 | 27402.8 | 27982.6 | 134 | 134 |  |  |  |
| data/materials/ground-asphalt/orm.webp | 16567.9 | 27706.6 | 27948.8 | 54 | 54 |  |  |  |
| data/materials/ground-asphalt/normal.webp | 16567.8 | 27674.2 | 27904.7 | 52 | 52 |  |  |  |
| data/materials/ground-rock/albedo.webp | 16554 | 27076.3 | 27724.6 | 151 | 151 |  |  |  |
| data/materials/ground-concrete/normal.webp | 16557.8 | 27443.8 | 27659.8 | 50 | 50 |  |  |  |
| data/materials/ground-concrete/orm.webp | 16557.8 | 27512.2 | 27628.7 | 26 | 25 |  |  |  |
| data/materials/ground-rock/normal.webp | 16554.1 | 27224.2 | 27498.8 | 65 | 65 |  |  |  |
| data/materials/ground-forest/normal.webp | 16553.9 | 27002.3 | 27466.6 | 111 | 111 |  |  |  |
| data/materials/ground-rock/orm.webp | 16554.2 | 27303.4 | 27397 | 21 | 21 |  |  |  |
| data/materials/ground-forest/orm.webp | 16553.9 | 27073 | 27357.4 | 65 | 65 |  |  |  |
| data/imagery/low-atlas/3.webp | 15620.4 | 26708.2 | 27209.9 | 118 | 118 |  |  |  |
| data/materials/road-setts/normal.webp | 13108.4 | 26080.5 | 27178.2 | 258 | 258 |  |  |  |

### Requests gating ready (last to finish before ready at 11460 ms)

Network for the ready path ends at 11152 ms; the remaining 308 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 2480.7 | 2531.4 | 11151.5 | 4346 | 4345 | 5215 |  | pre-ready |
| data/materials/ground-grass/albedo.webp | 5833.6 | 8207.4 | 8927.5 | 263 | 263 |  |  | pre-ready |
| data/materials/ground-gravel/albedo.webp | 3583.3 | 8032.7 | 8702.2 | 164 | 164 |  |  | pre-ready |
| data/materials/ground-grass/normal.webp | 5833.7 | 8373.4 | 8696.4 | 84 | 84 |  |  | pre-ready |
| data/materials/ground-grass/orm.webp | 5833.8 | 8396.2 | 8608.6 | 51 | 50 |  |  | pre-ready |
| data/materials/ground-gravel/normal.webp | 3583.3 | 8085.4 | 8476.6 | 89 | 89 |  |  | pre-ready |
| data/materials/facade-plaster/normal.webp | 3379.7 | 6805 | 8349 | 363 | 363 |  |  | pre-ready |
| data/materials/ground-gravel/orm.webp | 3583.3 | 8156.2 | 8327.8 | 39 | 38 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/normal.webp | 3509 | 7925.8 | 8161 | 56 | 55 |  |  | pre-ready |
| data/materials/road-granite/albedo.webp | 3471.9 | 7721.8 | 8109.5 | 93 | 92 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/orm.webp | 3509 | 7967.8 | 8038.5 | 17 | 17 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/albedo.webp | 3508.9 | 7865.8 | 7985.8 | 29 | 29 |  |  | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 57 (0) | 9.56 | 9.55 | 9.55 | 11467 | 29244 |
| data/materials | 120 (59) | 8.32 | 8.29 | 8.29 | 2901 | 28983 |
| data/buildings | 5 (3) | 5.37 | 5.37 | 7.27 | 340 | 18758 |
| data/horizon | 6 (2) | 2.84 | 2.84 | 3.30 | 340 | 29330 |
| data/roads | 7 (6) | 2.05 | 5.39 | 7.58 | 340 | 23004 |
| data/imagery/low-atlas | 5 (0) | 1.96 | 1.96 | 1.96 | 13168 | 27210 |
| data/terrain | 3 (2) | 1.12 | 1.12 | 3.76 | 52 | 16655 |
| data/signs | 3 (0) | 0.84 | 0.90 | 1.12 | 11460 | 20467 |
| assets (js/css) | 91 (89) | 0.78 | 2.19 | 2.19 | 51 | 16603 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 3090 | 6907 |
| data/grass | 4 (0) | 0.44 | 0.43 | 9.43 | 11587 | 21211 |
| data/water | 7 (6) | 0.42 | 0.42 | 3.61 | 340 | 12940 |
| data/people | 1 (0) | 0.36 | 0.36 | 0.78 | 11460 | 13005 |
| data/trees | 1 (1) | 0.21 | 0.21 | 0.22 | 340 | 2137 |
| data/traffic | 6 (2) | 0.18 | 0.53 | 0.53 | 340 | 12688 |
| data/props | 2 (1) | 0.12 | 0.28 | 0.28 | 340 | 12762 |
| data/hero-ouchy | 1 (1) | 0.11 | 0.42 | 0.42 | 340 | 2125 |
| data/rail | 2 (1) | 0.08 | 0.11 | 0.29 | 340 | 11822 |
| data/walls | 1 (1) | 0.07 | 0.07 | 0.26 | 340 | 1652 |
| data/metro | 2 (1) | 0.06 | 0.17 | 0.17 | 340 | 12971 |
| data/hero-stfrancois | 1 (1) | 0.04 | 0.19 | 0.19 | 340 | 1893 |
| data/hero-flon | 2 (2) | 0.03 | 0.03 | 0.03 | 340 | 2029 |
| data/hero-gare | 1 (1) | 0.01 | 0.06 | 0.06 | 340 | 1763 |
| data/boats | 1 (0) | 0.01 | 0.04 | 0.04 | 11460 | 11571 |
| data/hero-palud | 1 (1) | 0.01 | 0.03 | 0.03 | 340 | 1838 |
| data/heroes | 1 (1) | 0.01 | 0.02 | 0.02 | 340 | 1477 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 340 | 1355 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 340 | 1409 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 49 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 2520 | 13168 |
| data/hero-lakeside | 1 (1) | 0.00 | 0.00 | 0.00 | 341 | 1936 |

### Longest main-thread tasks (> 50 ms)

460 ms @ 2459 · 154 ms @ 11464 · 103 ms @ 11321 · 67 ms @ 11250 · 66 ms @ 11708 · 60 ms @ 2920 · 60 ms @ 17479 · 59 ms @ 3311 · 58 ms @ 6957 · 55 ms @ 29397 · 52 ms @ 11890 · 51 ms @ 11645

## Size audit (files in the build)

| file | on disk | raw | gzip -9 | brotli 11 |
|---|---:|---:|---:|---:|
| data/terrain/height.bin | 3.75 | 3.75 | 2.34 | 1.75 |
| data/roads/roads.json | 1.97 | 1.97 | 0.35 | 0.28 |
| data/roads/areas.bin.gz | 1.05 | 2.80 | 1.15 | 0.74 |
| data/buildings/buildings.bin.gz | 4.35 | 5.21 | 4.35 | 3.90 |
| data/buildings/footprints.bin.gz | 0.39 | 0.58 | 0.39 | 0.32 |
| data/horizon/ring.webp | 1.04 | 1.04 | 1.04 | 1.04 |
| data/horizon/far.webp | 0.51 | 0.51 | 0.51 | 0.51 |
| data/horizon/buildings.bin.gz | 0.75 | 1.05 | 0.75 | 0.60 |
| data/horizon/far.bin.gz | 0.35 | 0.45 | 0.35 | 0.33 |
| data/horizon/ring.bin.gz | 0.18 | 0.24 | 0.18 | 0.17 |
| data/imagery/overview.webp | 0.74 | 0.74 | 0.74 | 0.74 |
| data/props/props.json | 0.14 | 0.14 | 0.06 | 0.05 |
| data/roads/bridges.json | 0.17 | 0.17 | 0.05 | 0.03 |
| imagery/low (120 files) | 1.86 | | | |
| imagery/high (120 files, streamed) | 18.34 | | | |

<!-- OPPORTUNITIES -->
