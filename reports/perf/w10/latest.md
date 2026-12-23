# Load-time benchmark

2026-12-23T05:28:14.528Z · Chromium 161.0.8219.4 · GPU (ANGLE Metal) · cold cache, fresh context per run · median of 1 runs
Build: `/tmp/ca-qa4` · served by tools/static-server.mjs (GitHub Pages-like: gzip text only, no-store)

## Headline (median)

| metric | 25mbit | 10mbit |
|---|---:|---:|
| loading screen painted (FCP) | 0.28 s | 0.42 s |
| `__game.ready` | 4.74 s | 10.80 s |
| **first flyover frame** (goal < 20 s) | **4.88 s** | **10.93 s** |
| visually complete (requests of first 10 s of flyover done) | — | 28.91 s |
| last byte before ready → ready (main-thread tail) | 0.30 s | 0.30 s |
| transferred before ready | 12.77 MB (178 req) | 12.77 MB (178 req) |
| transferred total (to visually complete) | 36.49 MB | 35.23 MB |
| decoded total (HTTP) / after app gunzip | 42.44 / 71.41 MB | 41.18 / 61.16 MB |
| long tasks before ready (count / ms) | 6 / 416 ms | 6 / 738 ms |
| long tasks in flyover window (count / ms) | 6 / 344 ms | 3 / 182 ms |
| flyover frame interval median / p95 / max | 16.6 / 24.8 / 84.6 ms | 16.6 / 23.4 / 85.7 ms |
| frames > 50 ms in flyover window | 8 | 6 |
| render() CPU median / p95 | 0 / 0.1 ms | 0 / 0.1 ms |
| JS heap at ready / after window | 1079.9 / 1114.6 MB | 1096.8 / 1148.1 MB |
| draw calls / triangles at t=0 flyover frame | 1 / 0.00 M | 1 / 0.00 M |

Per-run values (ready / first frame / visually complete):

- 25mbit: 4.74 s / 4.88 s / —
- 10mbit: 10.80 s / 10.93 s / 28.91 s

## Waterfall — 25mbit (25 Mbit/s down / 5 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 505, ready 4566

- layers: buildings 3863, terrain 2403, roads 2104, water 1399, horizon 1147, hero-stfrancois 902, hero-flon 869, hero-lakeside 861, hero-palud 783, clouds 770, trees 705, walls 661, hero-gare 554, hero-ouchy 545, props 436, heroes 338, landmarks 288, docks 214, boats 154, signs 154, sky 137, rail 35, metro 35, traffic 35, people 35, grass 35, audio 35
- colliders: buildings 1143, props 1095, trees 705, walls 661, hero-lakeside 596, hero-flon 593, hero-palud 574, hero-stfrancois 560, hero-gare 554, hero-ouchy 534, rail 339, heroes 338, roads 274, docks 214, traffic 61, metro 61

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 739.7 | 1163.5 | 4437.8 | 4307 | 4306 | 5178 |  | pre-ready |
| data/terrain/height.21cda7a3.gz | 159.5 | 203.6 | 710.1 | 1096 | 1096 | 3750 |  | pre-ready |
| data/horizon/ring.webp | 4906.4 | 5385.6 | 7078.7 | 1045 | 1045 |  |  |  |
| data/roads/areas.bin.gz | 739.8 | 1176.6 | 2344 | 804 | 804 | 2149 |  | pre-ready |
| data/horizon/buildings.bin.gz | 4906.6 | 5386.1 | 6557.5 | 748 | 748 | 1047 |  |  |
| data/imagery/overview.webp | 1366.9 | 1902.9 | 3082.8 | 739 | 739 |  |  | pre-ready |
| data/signs/atlas.webp | 5195.2 | 5595.1 | 6733.1 | 691 | 690 |  |  |  |
| data/materials/trees-foliage/albedo.webp | 5303.1 | 7950.9 | 8899.3 | 583 | 583 |  |  |  |
| data/imagery/low-atlas/1.webp | 6384.1 | 6698.1 | 7726.3 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 6384.1 | 6600.1 | 7614 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 6384.2 | 6775.3 | 7780.5 | 570 | 569 |  |  |  |
| data/buildings/details.bin.gz | 6795.1 | 7172.8 | 8041.6 | 535 | 534 | 1313 |  |  |
| data/horizon/far.webp | 7188.6 | 9706.7 | 10489.5 | 509 | 508 |  |  |  |
| data/buildings/footprints.bin.gz | 739.8 | 1170.4 | 1816.5 | 397 | 397 | 600 |  | pre-ready |
| data/grass/mask.bin.gz | 5347.4 | 8084.3 | 8722.3 | 388 | 388 | 9375 |  |  |
| data/grass/mask.bin.gz | 8875.1 | 10511.2 | 11117 | 388 | 388 | 9375 |  |  |
| data/materials/facade-plaster/normal.webp | 1888.2 | 2861.4 | 3392.8 | 363 | 363 |  |  | pre-ready |
| data/roads/roads.json | 740.4 | 1197.2 | 1807.4 | 359 | 1966 |  | gzip | pre-ready |
| data/roads/roads.json | 11176.3 | 11217.7 | 11737.6 | 359 | 1966 |  | gzip |  |
| data/people/people.bin.gz | 4742.3 | 4791.1 | 5349.3 | 356 | 356 | 776 |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/high/5_10.webp | 37781.9 | 37831.8 | 37833.3 | 5 | 5 |  |  |  |
| data/imagery/high/5_8.webp | 34482.2 | 34531.7 | 34622.1 | 189 | 188 |  |  |  |
| data/imagery/high/5_9.webp | 34482.3 | 34532.5 | 34591.8 | 93 | 93 |  |  |  |
| data/imagery/high/6_9.webp | 12312.1 | 12355.5 | 12403.9 | 152 | 152 |  |  |  |
| data/imagery/high/6_8.webp | 12069.1 | 12111.1 | 12323.7 | 185 | 185 |  |  |  |
| data/imagery/high/6_7.webp | 12053.3 | 12094.7 | 12316.1 | 180 | 180 |  |  |  |
| data/imagery/high/6_5.webp | 12034.8 | 12078.3 | 12314.6 | 202 | 202 |  |  |  |
| data/imagery/high/6_6.webp | 12037.9 | 12079 | 12311.7 | 199 | 199 |  |  |  |
| data/imagery/high/7_4.webp | 11854 | 11896 | 12068.8 | 185 | 185 |  |  |  |
| data/imagery/high/3_0.webp | 11806.6 | 11848.5 | 12053 | 184 | 184 |  |  |  |
| data/imagery/high/6_0.webp | 11771.1 | 11812 | 12037.6 | 205 | 205 |  |  |  |
| data/imagery/high/7_0.webp | 11784.4 | 11825.9 | 12031.8 | 177 | 177 |  |  |  |
| data/imagery/high/7_1.webp | 11639 | 11681.4 | 11853.7 | 180 | 180 |  |  |  |
| data/imagery/high/7_3.webp | 11518.4 | 11560.9 | 11806.3 | 198 | 198 |  |  |  |
| data/imagery/high/7_2.webp | 11496 | 11537.9 | 11784.2 | 180 | 180 |  |  |  |
| data/imagery/high/6_4.webp | 11444.6 | 11487 | 11747.2 | 185 | 185 |  |  |  |
| data/roads/roads.json | 11176.3 | 11217.7 | 11737.6 | 359 | 1966 |  | gzip |  |
| data/imagery/high/4_0.webp | 11322.2 | 11364.6 | 11638.7 | 192 | 192 |  |  |  |
| data/imagery/high/5_0.webp | 11177.5 | 11219.7 | 11518.2 | 204 | 203 |  |  |  |
| data/imagery/high/6_1.webp | 11176.5 | 11218.3 | 11495.7 | 186 | 186 |  |  |  |

### Requests gating ready (last to finish before ready at 4742 ms)

Network for the ready path ends at 4438 ms; the remaining 304 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 739.7 | 1163.5 | 4437.8 | 4307 | 4306 | 5178 |  | pre-ready |
| data/materials/ground-gravel/albedo.webp | 1931.8 | 3444.6 | 3615 | 164 | 164 |  |  | pre-ready |
| data/materials/ground-gravel/normal.webp | 1931.8 | 3460.9 | 3574.8 | 89 | 89 |  |  | pre-ready |
| data/materials/ground-gravel/orm.webp | 1931.8 | 3474.8 | 3534.4 | 39 | 38 |  |  | pre-ready |
| data/materials/road-granite/albedo.webp | 1901.1 | 3409.1 | 3530.6 | 93 | 92 |  |  | pre-ready |
| data/materials/road-granite/orm.webp | 1901.2 | 3434.5 | 3470.1 | 30 | 30 |  |  | pre-ready |
| data/materials/road-granite/normal.webp | 1901.2 | 3413.9 | 3432.6 | 18 | 18 |  |  | pre-ready |
| data/materials/hero-lakeside-rubble/normal.webp | 1890.2 | 3299.6 | 3418.7 | 103 | 103 |  |  | pre-ready |
| data/materials/hero-lakeside-marble/orm.webp | 1899.3 | 3388.5 | 3402.9 | 15 | 14 |  |  | pre-ready |
| data/materials/facade-plaster/normal.webp | 1888.2 | 2861.4 | 3392.8 | 363 | 363 |  |  | pre-ready |
| data/materials/hero-lakeside-rubble/orm.webp | 1890.2 | 3325.6 | 3372.2 | 31 | 31 |  |  | pre-ready |
| data/materials/hero-lakeside-marble/normal.webp | 1899.3 | 3351.1 | 3367.8 | 12 | 12 |  |  | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 69 (0) | 10.43 | 10.41 | 10.41 | 4749 | 37833 |
| data/materials | 112 (51) | 8.17 | 8.14 | 8.14 | 1078 | 10879 |
| data/buildings | 5 (3) | 5.28 | 5.28 | 7.15 | 193 | 8042 |
| data/horizon | 6 (2) | 2.84 | 2.84 | 3.30 | 193 | 10490 |
| data/imagery/low-atlas | 5 (0) | 1.96 | 1.96 | 1.96 | 6384 | 9902 |
| data/roads | 7 (6) | 1.81 | 5.14 | 6.92 | 193 | 11738 |
| data/terrain | 3 (2) | 1.10 | 1.10 | 3.76 | 55 | 8875 |
| data/signs | 3 (0) | 0.84 | 0.91 | 1.13 | 4742 | 6733 |
| data/grass | 5 (0) | 0.82 | 0.82 | 18.80 | 4877 | 11117 |
| assets (js/css) | 90 (88) | 0.77 | 2.16 | 2.16 | 52 | 8830 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 1367 | 3083 |
| data/water | 7 (6) | 0.42 | 0.42 | 3.61 | 193 | 5329 |
| data/people | 1 (0) | 0.36 | 0.36 | 0.78 | 4742 | 5349 |
| data/trees | 1 (1) | 0.22 | 0.22 | 0.23 | 193 | 1119 |
| data/traffic | 6 (2) | 0.18 | 0.52 | 0.52 | 193 | 5303 |
| data/props | 2 (1) | 0.12 | 0.28 | 0.28 | 193 | 5347 |
| data/hero-ouchy | 1 (1) | 0.11 | 0.42 | 0.42 | 193 | 1156 |
| data/rail | 2 (1) | 0.08 | 0.11 | 0.29 | 193 | 4904 |
| data/walls | 1 (1) | 0.07 | 0.07 | 0.26 | 193 | 1036 |
| data/metro | 2 (1) | 0.06 | 0.17 | 0.17 | 193 | 5422 |
| data/hero-stfrancois | 1 (1) | 0.04 | 0.18 | 0.18 | 193 | 1130 |
| data/hero-flon | 2 (2) | 0.03 | 0.03 | 0.03 | 193 | 1154 |
| data/boats | 1 (0) | 0.01 | 0.04 | 0.04 | 4742 | 4817 |
| data/hero-gare | 1 (1) | 0.01 | 0.05 | 0.05 | 193 | 1094 |
| data/hero-palud | 1 (1) | 0.01 | 0.03 | 0.03 | 193 | 1097 |
| data/heroes | 1 (1) | 0.01 | 0.02 | 0.02 | 193 | 983 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 193 | 935 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 193 | 976 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 50 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 775 | 6382 |
| data/hero-lakeside | 1 (1) | 0.00 | 0.00 | 0.00 | 193 | 1161 |

### Longest main-thread tasks (> 50 ms)

155 ms @ 4746 · 100 ms @ 4607 · 96 ms @ 1079 · 71 ms @ 4987 · 67 ms @ 4536 · 59 ms @ 7129 · 57 ms @ 4917 · 54 ms @ 5141 · 53 ms @ 722 · 52 ms @ 5088 · 51 ms @ 11248 · 50 ms @ 964

Errors: `visually complete: 1 requests still pending after settle timeout`


## Waterfall — 10mbit (10 Mbit/s down / 2 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 2070, ready 10483

- layers: buildings 8207, terrain 4449, roads 4066, water 1406, clouds 891, sky 815, hero-stfrancois 752, hero-flon 698, hero-lakeside 681, hero-palud 576, hero-ouchy 385, horizon 379, hero-gare 370, heroes 367, docks 366, props 366, walls 366, landmarks 366, trees 103, boats 39, rail 39, metro 39, traffic 39, people 39, grass 39, signs 39, audio 39
- colliders: buildings 1777, props 1602, roads 370, docks 370, walls 370, heroes 370, rail 370, hero-ouchy 370, hero-gare 370, hero-stfrancois 370, hero-palud 370, hero-flon 370, hero-lakeside 370, trees 361, metro 40, traffic 39

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 2453.7 | 2502.9 | 10497.5 | 4307 | 4306 | 5178 |  | pre-ready |
| data/terrain/height.21cda7a3.gz | 187.5 | 230.2 | 2416.6 | 1096 | 1096 | 3750 |  | pre-ready |
| data/horizon/ring.webp | 10955.1 | 12158.2 | 16770.8 | 1045 | 1045 |  |  |  |
| data/roads/areas.bin.gz | 2453.9 | 2505.4 | 6020.2 | 804 | 804 | 2149 |  | pre-ready |
| data/horizon/buildings.bin.gz | 10955.3 | 12191.6 | 15536.3 | 748 | 748 | 1047 |  |  |
| data/imagery/overview.webp | 2993.5 | 3482.2 | 6835.1 | 739 | 739 |  |  | pre-ready |
| data/signs/atlas.webp | 11471.1 | 16629.4 | 19804.7 | 691 | 690 |  |  |  |
| data/materials/trees-foliage/albedo.webp | 12069.8 | 18011.8 | 20687.5 | 583 | 583 |  |  |  |
| data/imagery/low-atlas/1.webp | 12507.9 | 13040.1 | 15764.3 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 12507.8 | 12622.7 | 15326.2 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 12507.9 | 13109.8 | 15787 | 570 | 569 |  |  |  |
| data/buildings/details.bin.gz | 12811.4 | 15405.3 | 17783.8 | 535 | 534 | 1313 |  |  |
| data/horizon/far.webp | 16885.8 | 27376.6 | 28909.1 | 509 | 508 |  |  |  |
| data/buildings/footprints.bin.gz | 2453.9 | 2504.3 | 4175.9 | 397 | 397 | 600 |  | pre-ready |
| data/grass/mask.bin.gz | 12130.1 | 18698.2 | 20493.4 | 388 | 388 | 9375 |  |  |
| data/materials/facade-plaster/normal.webp | 3269.6 | 6387.4 | 7943.8 | 363 | 363 |  |  | pre-ready |
| data/roads/roads.json | 2454.8 | 2507.5 | 4016.3 | 359 | 1966 |  | gzip | pre-ready |
| data/roads/roads.json | 20554.7 | 20632.8 | 22212 | 359 | 1966 |  | gzip |  |
| data/people/people.bin.gz | 10800.5 | 10852.5 | 12352.6 | 356 | 356 | 776 |  |  |
| data/horizon/far.bin.gz | 16885.8 | 16977.5 | 18628.3 | 354 | 354 | 451 |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/horizon/far.webp | 16885.8 | 27376.6 | 28909.1 | 509 | 508 |  |  |  |
| data/imagery/high/6_9.webp | 28434.1 | 28479.4 | 28814.2 | 152 | 152 |  |  |  |
| data/imagery/high/6_8.webp | 26369 | 27933.4 | 28679.9 | 185 | 185 |  |  |  |
| data/materials/ground-asphalt/albedo.webp | 15929 | 27193 | 28610.3 | 322 | 322 |  |  |  |
| data/imagery/high/6_6.webp | 25672.9 | 27584.2 | 28502 | 199 | 199 |  |  |  |
| data/imagery/high/6_7.webp | 25760.2 | 27615.4 | 28459.1 | 180 | 180 |  |  |  |
| data/imagery/high/6_5.webp | 25508.6 | 27490.6 | 28431.4 | 202 | 202 |  |  |  |
| data/materials/ground-forest/albedo.webp | 15878.5 | 26471.9 | 27886.7 | 320 | 319 |  |  |  |
| data/materials/ground-concrete/albedo.webp | 15924.3 | 26993.9 | 27568.6 | 134 | 134 |  |  |  |
| data/materials/ground-asphalt/orm.webp | 15929 | 27296.3 | 27538.6 | 54 | 54 |  |  |  |
| data/materials/ground-asphalt/normal.webp | 15929 | 27214.7 | 27443.8 | 52 | 52 |  |  |  |
| data/materials/ground-rock/albedo.webp | 15884.6 | 26674.5 | 27329.8 | 151 | 151 |  |  |  |
| data/materials/ground-concrete/normal.webp | 15924.3 | 27032.2 | 27249.4 | 50 | 50 |  |  |  |
| data/materials/ground-concrete/orm.webp | 15924.4 | 27049 | 27167.8 | 26 | 25 |  |  |  |
| data/materials/ground-grass/albedo.webp | 15876.1 | 26020.6 | 27147.5 | 263 | 263 |  |  |  |
| data/materials/ground-rock/normal.webp | 15884.6 | 26710.7 | 27002.2 | 65 | 65 |  |  |  |
| data/materials/ground-forest/normal.webp | 15878.6 | 26493.4 | 26986.6 | 111 | 111 |  |  |  |
| data/materials/ground-rock/orm.webp | 15884.6 | 26847.4 | 26948.2 | 21 | 21 |  |  |  |
| data/materials/ground-forest/orm.webp | 15878.6 | 26507.8 | 26800.6 | 65 | 65 |  |  |  |
| data/materials/ground-soil/normal.webp | 15876.4 | 26413 | 26663.9 | 63 | 62 |  |  |  |

### Requests gating ready (last to finish before ready at 10800 ms)

Network for the ready path ends at 10498 ms; the remaining 303 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 2453.7 | 2502.9 | 10497.5 | 4307 | 4306 | 5178 |  | pre-ready |
| data/materials/ground-gravel/albedo.webp | 3507.8 | 7659.4 | 8125.1 | 164 | 164 |  |  | pre-ready |
| data/materials/ground-gravel/normal.webp | 3507.9 | 7700.2 | 8020.6 | 89 | 89 |  |  | pre-ready |
| data/materials/facade-plaster/normal.webp | 3269.6 | 6387.4 | 7943.8 | 363 | 363 |  |  | pre-ready |
| data/materials/ground-gravel/orm.webp | 3507.9 | 7737.6 | 7911.3 | 39 | 38 |  |  | pre-ready |
| data/materials/road-granite/albedo.webp | 3382.9 | 7480.6 | 7877.9 | 93 | 92 |  |  | pre-ready |
| data/materials/road-granite/orm.webp | 3383 | 7567 | 7690.3 | 30 | 30 |  |  | pre-ready |
| data/materials/hero-lakeside-rubble/normal.webp | 3292.6 | 7233.4 | 7654.7 | 103 | 103 |  |  | pre-ready |
| data/materials/road-granite/normal.webp | 3383 | 7532.2 | 7612.6 | 18 | 18 |  |  | pre-ready |
| data/materials/hero-lakeside-marble/orm.webp | 3360.8 | 7463.8 | 7520.3 | 15 | 14 |  |  | pre-ready |
| data/materials/hero-lakeside-marble/normal.webp | 3360.8 | 7447.2 | 7486.7 | 12 | 12 |  |  | pre-ready |
| data/materials/hero-lakeside-rubble/albedo.webp | 3292.6 | 7210.6 | 7433.8 | 53 | 52 |  |  | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 57 (0) | 9.56 | 9.55 | 9.55 | 10807 | 28814 |
| data/materials | 112 (51) | 8.17 | 8.14 | 8.14 | 2821 | 28610 |
| data/buildings | 5 (3) | 5.28 | 5.28 | 7.15 | 339 | 17784 |
| data/horizon | 6 (2) | 2.84 | 2.84 | 3.30 | 339 | 28909 |
| data/imagery/low-atlas | 5 (0) | 1.96 | 1.96 | 1.96 | 12508 | 26428 |
| data/roads | 7 (6) | 1.81 | 5.14 | 6.92 | 339 | 22212 |
| data/terrain | 3 (2) | 1.10 | 1.10 | 3.76 | 55 | 16021 |
| data/signs | 3 (0) | 0.84 | 0.91 | 1.13 | 10801 | 19805 |
| assets (js/css) | 90 (88) | 0.77 | 2.16 | 2.16 | 53 | 15969 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 2994 | 6835 |
| data/grass | 4 (0) | 0.44 | 0.43 | 9.43 | 10926 | 20642 |
| data/water | 7 (6) | 0.42 | 0.42 | 3.61 | 339 | 12283 |
| data/people | 1 (0) | 0.36 | 0.36 | 0.78 | 10801 | 12353 |
| data/trees | 1 (1) | 0.22 | 0.22 | 0.23 | 339 | 2141 |
| data/traffic | 6 (2) | 0.18 | 0.52 | 0.52 | 339 | 12024 |
| data/props | 2 (1) | 0.12 | 0.28 | 0.28 | 339 | 12102 |
| data/hero-ouchy | 1 (1) | 0.11 | 0.42 | 0.42 | 339 | 2107 |
| data/rail | 2 (1) | 0.08 | 0.11 | 0.29 | 339 | 11166 |
| data/walls | 1 (1) | 0.07 | 0.07 | 0.26 | 339 | 1639 |
| data/metro | 2 (1) | 0.06 | 0.17 | 0.17 | 339 | 12314 |
| data/hero-stfrancois | 1 (1) | 0.04 | 0.18 | 0.18 | 339 | 1875 |
| data/hero-flon | 2 (2) | 0.03 | 0.03 | 0.03 | 339 | 2019 |
| data/boats | 1 (0) | 0.01 | 0.04 | 0.04 | 10800 | 10915 |
| data/hero-gare | 1 (1) | 0.01 | 0.05 | 0.05 | 339 | 1742 |
| data/hero-palud | 1 (1) | 0.01 | 0.03 | 0.03 | 339 | 1818 |
| data/heroes | 1 (1) | 0.01 | 0.02 | 0.02 | 339 | 1463 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 339 | 1340 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 339 | 1394 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 52 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 2494 | 12508 |
| data/hero-lakeside | 1 (1) | 0.00 | 0.00 | 0.00 | 339 | 1917 |

### Longest main-thread tasks (> 50 ms)

407 ms @ 2432 · 146 ms @ 10804 · 100 ms @ 10665 · 73 ms @ 11028 · 65 ms @ 10596 · 59 ms @ 16827 · 57 ms @ 2839 · 57 ms @ 3212 · 52 ms @ 4179 · 50 ms @ 11235

## Size audit (files in the build)

| file | on disk | raw | gzip -9 | brotli 11 |
|---|---:|---:|---:|---:|
| data/terrain/height.bin | 3.75 | 3.75 | 2.37 | 1.75 |
| data/roads/roads.json | 1.97 | 1.97 | 0.35 | 0.28 |
| data/roads/areas.bin.gz | 0.80 | 2.15 | 0.88 | 0.56 |
| data/buildings/buildings.bin.gz | 4.31 | 5.18 | 4.31 | 3.86 |
| data/buildings/footprints.bin.gz | 0.40 | 0.60 | 0.40 | 0.33 |
| data/horizon/ring.webp | 1.04 | 1.04 | 1.04 | 1.04 |
| data/horizon/far.webp | 0.51 | 0.51 | 0.51 | 0.51 |
| data/horizon/buildings.bin.gz | 0.75 | 1.05 | 0.75 | 0.60 |
| data/horizon/far.bin.gz | 0.35 | 0.45 | 0.35 | 0.33 |
| data/horizon/ring.bin.gz | 0.18 | 0.24 | 0.18 | 0.17 |
| data/imagery/overview.webp | 0.74 | 0.74 | 0.74 | 0.74 |
| data/props/props.json | 0.14 | 0.14 | 0.06 | 0.05 |
| data/roads/bridges.json | 0.16 | 0.16 | 0.05 | 0.03 |
| imagery/low (120 files) | 1.86 | | | |
| imagery/high (120 files, streamed) | 18.34 | | | |

<!-- OPPORTUNITIES -->
