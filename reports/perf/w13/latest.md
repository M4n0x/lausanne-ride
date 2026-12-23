# Load-time benchmark

2026-12-23T10:28:47.122Z · Chromium 161.0.8219.4 · GPU (ANGLE Metal) · cold cache, fresh context per run · median of 1 runs
Build: `/tmp/ca-r6` · served by tools/static-server.mjs (GitHub Pages-like: gzip text only, no-store)

## Headline (median)

| metric | 25mbit | 10mbit |
|---|---:|---:|
| loading screen painted (FCP) | 0.28 s | 0.42 s |
| `__game.ready` | 5.04 s | 12.58 s |
| **first flyover frame** (goal < 20 s) | **5.18 s** | **12.80 s** |
| visually complete (requests of first 10 s of flyover done) | — | 30.51 s |
| last byte before ready → ready (main-thread tail) | 0.31 s | 1.35 s |
| transferred before ready | 13.68 MB (187 req) | 13.68 MB (187 req) |
| transferred total (to visually complete) | 37.21 MB | 35.92 MB |
| decoded total (HTTP) / after app gunzip | 43.34 / 72.93 MB | 42.05 / 62.65 MB |
| long tasks before ready (count / ms) | 7 / 605 ms | 7 / 876 ms |
| long tasks in flyover window (count / ms) | 5 / 296 ms | 5 / 286 ms |
| flyover frame interval median / p95 / max | 16.5 / 24.9 / 88.7 ms | 16.5 / 24.2 / 133.7 ms |
| frames > 50 ms in flyover window | 8 | 7 |
| render() CPU median / p95 | 0 / 0.1 ms | 0 / 0.1 ms |
| JS heap at ready / after window | 800 / 1124.4 MB | 558.4 / 866.2 MB |
| draw calls / triangles at t=0 flyover frame | 1 / 0.00 M | 1 / 0.00 M |

Per-run values (ready / first frame / visually complete):

- 25mbit: 5.04 s / 5.18 s / —
- 10mbit: 12.58 s / 12.80 s / 30.51 s

## Waterfall — 25mbit (25 Mbit/s down / 5 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 525, ready 4868

- layers: buildings 4129, roads 2696, terrain 2491, water 1425, horizon 1100, hero-lakeside 1011, hero-stfrancois 1005, hero-flon 967, clouds 897, hero-palud 878, trees 799, walls 670, hero-gare 602, hero-ouchy 593, heroes 550, landmarks 501, props 488, docks 201, boats 136, sky 133, rail 36, metro 36, traffic 36, people 36, grass 36, signs 36, audio 36
- colliders: buildings 1143, props 1093, trees 799, walls 670, hero-lakeside 637, hero-flon 635, hero-palud 613, hero-stfrancois 608, hero-gare 602, hero-ouchy 581, rail 551, heroes 550, roads 316, docks 201, traffic 64, metro 64

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 754.9 | 1193.4 | 4729.7 | 4387 | 4387 | 5284 |  | pre-ready |
| data/terrain/height.33aa075d.gz | 154.8 | 197.4 | 725 | 1120 | 1119 | 3750 |  | pre-ready |
| data/roads/areas.bin.gz | 755.1 | 1195.4 | 2765.6 | 1055 | 1055 | 2806 |  | pre-ready |
| data/horizon/ring.webp | 5212.4 | 5691.6 | 7328.9 | 1045 | 1045 |  |  |  |
| data/horizon/buildings.bin.gz | 5212.5 | 5692.5 | 6810.5 | 748 | 748 | 1047 |  |  |
| data/imagery/overview.webp | 1475.3 | 1938 | 3144.3 | 739 | 739 |  |  | pre-ready |
| data/signs/atlas.webp | 5509.6 | 5897.5 | 7025.1 | 689 | 689 |  |  |  |
| data/materials/trees-foliage/albedo.webp | 5673.4 | 8129.5 | 9124.1 | 591 | 591 |  |  |  |
| data/imagery/low-atlas/1.webp | 6704.8 | 6853.2 | 7881.4 | 580 | 580 |  |  |  |
| data/buildings/details.bin.gz | 7085.7 | 7532.4 | 8487.6 | 575 | 574 | 1354 |  |  |
| data/imagery/low-atlas/0.webp | 6704.8 | 6846.5 | 7867.5 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 6704.8 | 7067.8 | 8038.8 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 7444.4 | 10162.8 | 10917.9 | 509 | 508 |  |  |  |
| data/grass/mask.bin.gz | 5752.2 | 8538 | 9189.8 | 387 | 387 | 9375 |  |  |
| data/grass/mask.bin.gz | 10107.9 | 10960.6 | 11539 | 387 | 387 | 9375 |  |  |
| data/buildings/footprints.bin.gz | 755 | 1194.1 | 1829 | 385 | 385 | 580 |  | pre-ready |
| data/materials/facade-plaster/normal.webp | 1900.5 | 2968.1 | 3519 | 363 | 363 |  |  | pre-ready |
| data/people/people.bin.gz | 5040.5 | 5087.8 | 5651.8 | 359 | 359 | 776 |  |  |
| data/horizon/far.bin.gz | 7444.5 | 7923.6 | 8495.8 | 354 | 354 | 451 |  |  |
| data/materials/road-asphalt/normal.webp | 6175.4 | 9333.3 | 9936.8 | 354 | 353 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/high/5_10.webp | 38044.1 | 38092.9 | 38094.5 | 5 | 5 |  |  |  |
| data/imagery/high/5_9.webp | 34960.7 | 35011 | 35040.8 | 93 | 93 |  |  |  |
| data/imagery/high/5_8.webp | 34711 | 34759.9 | 34820 | 189 | 188 |  |  |  |
| data/imagery/high/6_9.webp | 12531.4 | 12575.3 | 12623.7 | 152 | 152 |  |  |  |
| data/imagery/high/6_8.webp | 12364.2 | 12406.3 | 12561.4 | 185 | 185 |  |  |  |
| data/imagery/high/6_6.webp | 12264.6 | 12306 | 12535.9 | 199 | 199 |  |  |  |
| data/imagery/high/6_7.webp | 12274.2 | 12316.1 | 12529.7 | 180 | 180 |  |  |  |
| data/imagery/high/6_5.webp | 12256.4 | 12297.4 | 12528.8 | 202 | 202 |  |  |  |
| data/imagery/high/7_4.webp | 12175.3 | 12217.2 | 12359.8 | 185 | 185 |  |  |  |
| data/imagery/high/3_0.webp | 12025.1 | 12067 | 12273.9 | 184 | 184 |  |  |  |
| data/imagery/high/7_0.webp | 12012.1 | 12053.5 | 12260.9 | 177 | 177 |  |  |  |
| data/imagery/high/6_0.webp | 11992 | 12032.9 | 12256.1 | 205 | 205 |  |  |  |
| data/imagery/high/7_1.webp | 11964.4 | 12006 | 12175 | 180 | 180 |  |  |  |
| data/imagery/high/7_3.webp | 11770.2 | 11812.1 | 12024.8 | 198 | 198 |  |  |  |
| data/imagery/high/7_2.webp | 11764.8 | 11806.3 | 12010.8 | 180 | 180 |  |  |  |
| data/imagery/high/6_4.webp | 11745.7 | 11786.7 | 11991.6 | 185 | 185 |  |  |  |
| data/imagery/high/4_0.webp | 11732 | 11773.8 | 11960.9 | 192 | 192 |  |  |  |
| data/imagery/high/5_0.webp | 11517.1 | 11559.1 | 11769.9 | 204 | 203 |  |  |  |
| data/imagery/high/6_1.webp | 11504.7 | 11546.1 | 11760.2 | 186 | 186 |  |  |  |
| data/imagery/high/6_2.webp | 11486.4 | 11527.9 | 11743.9 | 184 | 183 |  |  |  |

### Requests gating ready (last to finish before ready at 5039 ms)

Network for the ready path ends at 4730 ms; the remaining 310 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 754.9 | 1193.4 | 4729.7 | 4387 | 4387 | 5284 |  | pre-ready |
| data/materials/ground-grass/albedo.webp | 4467.3 | 4508.8 | 4720.1 | 263 | 263 |  |  | pre-ready |
| data/materials/ground-grass/normal.webp | 4467.4 | 4509.6 | 4604.9 | 84 | 84 |  |  | pre-ready |
| data/materials/ground-grass/orm.webp | 4467.5 | 4510.3 | 4573.7 | 51 | 50 |  |  | pre-ready |
| data/materials/ground-grass/source.json | 4424.7 | 4466.2 | 4466.6 | 1 | 0 |  | gzip | pre-ready |
| data/materials/ground-gravel/albedo.webp | 1953.7 | 3645.8 | 3791.8 | 164 | 164 |  |  | pre-ready |
| data/materials/ground-gravel/normal.webp | 1953.7 | 3651.1 | 3748.6 | 89 | 89 |  |  | pre-ready |
| data/materials/ground-gravel/orm.webp | 1953.7 | 3666.9 | 3715 | 39 | 38 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/normal.webp | 1920 | 3567.1 | 3637.2 | 56 | 55 |  |  | pre-ready |
| data/materials/road-granite/albedo.webp | 1915.7 | 3522.5 | 3625.6 | 93 | 92 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/orm.webp | 1920 | 3601.1 | 3625.2 | 17 | 17 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/albedo.webp | 1920 | 3563.2 | 3609.8 | 29 | 29 |  |  | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 69 (0) | 10.43 | 10.41 | 10.41 | 5047 | 38095 |
| data/materials | 120 (59) | 8.32 | 8.30 | 8.30 | 1306 | 11231 |
| data/buildings | 5 (3) | 5.39 | 5.39 | 7.27 | 189 | 8488 |
| data/horizon | 6 (2) | 2.84 | 2.84 | 3.30 | 189 | 10918 |
| data/roads | 8 (6) | 2.05 | 5.31 | 7.51 | 189 | 9827 |
| data/imagery/low-atlas | 5 (0) | 1.96 | 1.96 | 1.96 | 6705 | 10383 |
| data/terrain | 3 (2) | 1.12 | 1.12 | 3.76 | 49 | 9219 |
| data/signs | 3 (0) | 0.84 | 0.90 | 1.12 | 5041 | 7025 |
| data/grass | 5 (0) | 0.82 | 0.82 | 18.81 | 5179 | 11539 |
| assets (js/css) | 91 (89) | 0.80 | 2.26 | 2.26 | 47 | 9167 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 1475 | 3144 |
| data/water | 7 (6) | 0.42 | 0.42 | 3.61 | 189 | 5632 |
| data/people | 1 (0) | 0.36 | 0.36 | 0.78 | 5041 | 5652 |
| data/trees | 1 (1) | 0.21 | 0.21 | 0.22 | 189 | 1123 |
| data/traffic | 6 (2) | 0.21 | 0.59 | 0.59 | 189 | 5632 |
| data/walls | 2 (1) | 0.15 | 0.15 | 0.57 | 189 | 10001 |
| data/props | 2 (1) | 0.12 | 0.27 | 0.27 | 189 | 5650 |
| data/hero-ouchy | 1 (1) | 0.11 | 0.42 | 0.42 | 189 | 1176 |
| data/metro | 3 (1) | 0.09 | 0.26 | 0.26 | 189 | 10108 |
| data/rail | 2 (1) | 0.08 | 0.11 | 0.29 | 189 | 5200 |
| data/hero-stfrancois | 1 (1) | 0.04 | 0.19 | 0.19 | 189 | 1150 |
| data/hero-flon | 2 (2) | 0.03 | 0.04 | 0.04 | 189 | 1173 |
| data/boats | 1 (0) | 0.02 | 0.07 | 0.07 | 5041 | 5129 |
| data/heroes | 1 (1) | 0.02 | 0.08 | 0.08 | 189 | 1009 |
| data/hero-gare | 1 (1) | 0.01 | 0.06 | 0.06 | 189 | 1115 |
| data/hero-palud | 1 (1) | 0.01 | 0.03 | 0.03 | 189 | 1111 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 189 | 945 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 189 | 982 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 46 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 792 | 6705 |
| data/hero-lakeside | 1 (1) | 0.00 | 0.00 | 0.00 | 189 | 1164 |

### Longest main-thread tasks (> 50 ms)

163 ms @ 5044 · 162 ms @ 1081 · 111 ms @ 4888 · 93 ms @ 978 · 70 ms @ 5302 · 69 ms @ 4815 · 62 ms @ 7382 · 61 ms @ 1493 · 58 ms @ 5225 · 55 ms @ 736 · 54 ms @ 3193 · 53 ms @ 5402

Errors: `visually complete: 1 requests still pending after settle timeout`


## Waterfall — 10mbit (10 Mbit/s down / 2 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 2150, ready 12260

- layers: buildings 8825, roads 5342, terrain 4550, water 1478, clouds 1004, sky 906, hero-lakeside 841, hero-stfrancois 836, hero-flon 778, hero-palud 654, hero-ouchy 451, horizon 445, hero-gare 436, docks 432, props 432, walls 432, landmarks 432, heroes 432, trees 110, audio 41, boats 40, rail 40, metro 40, traffic 40, people 40, grass 40, signs 40
- colliders: buildings 1691, props 1515, roads 436, docks 436, walls 436, heroes 436, rail 436, hero-ouchy 436, hero-gare 436, hero-stfrancois 436, hero-palud 436, hero-flon 436, hero-lakeside 436, trees 425, traffic 41, metro 41

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 2535.8 | 2577 | 11226.7 | 4387 | 4387 | 5284 |  | pre-ready |
| data/terrain/height.33aa075d.gz | 187.5 | 230.2 | 2498.3 | 1120 | 1119 | 3750 |  | pre-ready |
| data/roads/areas.bin.gz | 2536 | 2579.8 | 7225.1 | 1055 | 1055 | 2806 |  | pre-ready |
| data/horizon/ring.webp | 12839.7 | 13983.4 | 18589 | 1045 | 1045 |  |  |  |
| data/horizon/buildings.bin.gz | 12839.8 | 14014.6 | 17343.6 | 748 | 748 | 1047 |  |  |
| data/imagery/overview.webp | 3155.1 | 3621.4 | 6976.7 | 739 | 739 |  |  | pre-ready |
| data/signs/atlas.webp | 13219.3 | 19504.6 | 22683.5 | 689 | 689 |  |  |  |
| data/materials/trees-foliage/albedo.webp | 13938.2 | 21020.2 | 23709.5 | 591 | 591 |  |  |  |
| data/imagery/low-atlas/1.webp | 14270.7 | 14884.3 | 17621.8 | 580 | 580 |  |  |  |
| data/buildings/details.bin.gz | 14592.5 | 16140 | 18755.8 | 575 | 574 | 1354 |  |  |
| data/imagery/low-atlas/0.webp | 14270.6 | 14848.6 | 17554.7 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 14270.7 | 15315.4 | 17996.3 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 18702.7 | 29063.8 | 30508.7 | 509 | 508 |  |  |  |
| data/grass/mask.bin.gz | 13939.3 | 21078.9 | 22880.2 | 387 | 387 | 9375 |  |  |
| data/buildings/footprints.bin.gz | 2536 | 2578.9 | 4173.5 | 385 | 385 | 580 |  | pre-ready |
| data/materials/facade-plaster/normal.webp | 3442.5 | 6844.6 | 8387.5 | 363 | 363 |  |  | pre-ready |
| data/people/people.bin.gz | 12578.3 | 12622.6 | 14127.5 | 359 | 359 | 776 |  |  |
| data/horizon/far.bin.gz | 18702.7 | 19168.6 | 20789.9 | 354 | 354 | 451 |  |  |
| data/materials/road-asphalt/normal.webp | 14240.2 | 24464.2 | 26087.9 | 354 | 353 |  |  |  |
| data/roads/roads.json | 2536.7 | 2582 | 4024.6 | 352 | 1922 |  | gzip | pre-ready |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/horizon/far.webp | 18702.7 | 29063.8 | 30508.7 | 509 | 508 |  |  |  |
| data/imagery/high/6_9.webp | 30031.7 | 30077.8 | 30398.3 | 152 | 152 |  |  |  |
| data/imagery/high/6_8.webp | 27960 | 29541.4 | 30267.4 | 185 | 185 |  |  |  |
| data/materials/ground-asphalt/albedo.webp | 18233 | 28691.8 | 30141.5 | 322 | 322 |  |  |  |
| data/imagery/high/6_6.webp | 27268.9 | 29188.6 | 30109.1 | 199 | 199 |  |  |  |
| data/imagery/high/6_7.webp | 27749 | 29217.4 | 30059.9 | 180 | 180 |  |  |  |
| data/imagery/high/6_5.webp | 27204.3 | 29090.2 | 30028.8 | 202 | 202 |  |  |  |
| data/materials/ground-forest/albedo.webp | 18093.2 | 28094.3 | 29494.7 | 320 | 319 |  |  |  |
| data/materials/ground-concrete/albedo.webp | 18183.9 | 28594.7 | 29170.7 | 134 | 134 |  |  |  |
| data/materials/ground-asphalt/orm.webp | 18233.1 | 28900.6 | 29143 | 54 | 54 |  |  |  |
| data/materials/ground-asphalt/normal.webp | 18233.1 | 28811.8 | 29043.5 | 52 | 52 |  |  |  |
| data/materials/ground-rock/albedo.webp | 18137 | 28365.4 | 29018.3 | 151 | 151 |  |  |  |
| data/materials/ground-concrete/normal.webp | 18184 | 28635.4 | 28853.8 | 50 | 50 |  |  |  |
| data/materials/ground-concrete/orm.webp | 18184 | 28649.9 | 28765 | 26 | 25 |  |  |  |
| data/materials/ground-rock/normal.webp | 18137.1 | 28375 | 28645.1 | 65 | 65 |  |  |  |
| data/materials/ground-forest/orm.webp | 18093.3 | 28337.8 | 28603.1 | 65 | 65 |  |  |  |
| data/materials/ground-forest/normal.webp | 18093.3 | 28119.4 | 28590 | 111 | 111 |  |  |  |
| data/materials/ground-rock/orm.webp | 18137.1 | 28400.3 | 28501.2 | 21 | 21 |  |  |  |
| data/materials/road-setts/normal.webp | 14246.3 | 27249.4 | 28353.4 | 258 | 258 |  |  |  |
| data/imagery/low-atlas/3.webp | 16836.2 | 27827.8 | 28329.5 | 118 | 118 |  |  |  |

### Requests gating ready (last to finish before ready at 12578 ms)

Network for the ready path ends at 11227 ms; the remaining 1351 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 2535.8 | 2577 | 11226.7 | 4387 | 4387 | 5284 |  | pre-ready |
| data/materials/ground-grass/albedo.webp | 5879.5 | 8261.8 | 8973.5 | 263 | 263 |  |  | pre-ready |
| data/materials/ground-gravel/albedo.webp | 3638.6 | 8084.2 | 8747.8 | 164 | 164 |  |  | pre-ready |
| data/materials/ground-grass/normal.webp | 5879.6 | 8396.2 | 8723.8 | 84 | 84 |  |  | pre-ready |
| data/materials/ground-grass/orm.webp | 5879.7 | 8434.3 | 8648.2 | 51 | 50 |  |  | pre-ready |
| data/materials/ground-gravel/normal.webp | 3638.6 | 8133.1 | 8524.7 | 89 | 89 |  |  | pre-ready |
| data/materials/facade-plaster/normal.webp | 3442.5 | 6844.6 | 8387.5 | 363 | 363 |  |  | pre-ready |
| data/materials/ground-gravel/orm.webp | 3638.6 | 8177.9 | 8350.6 | 39 | 38 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/normal.webp | 3576.2 | 7977.5 | 8215.2 | 56 | 55 |  |  | pre-ready |
| data/materials/road-granite/albedo.webp | 3541.2 | 7749.5 | 8130.8 | 93 | 92 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/orm.webp | 3576.2 | 8014.7 | 8086.6 | 17 | 17 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/albedo.webp | 3576.1 | 7914.8 | 8037.5 | 29 | 29 |  |  | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 57 (0) | 9.53 | 9.51 | 9.51 | 12585 | 30398 |
| data/materials | 120 (59) | 8.32 | 8.30 | 8.30 | 2968 | 30142 |
| data/buildings | 5 (3) | 5.39 | 5.39 | 7.27 | 339 | 18756 |
| data/horizon | 6 (2) | 2.84 | 2.84 | 3.30 | 339 | 30509 |
| data/roads | 8 (6) | 2.05 | 5.31 | 7.51 | 339 | 20262 |
| data/imagery/low-atlas | 5 (0) | 1.96 | 1.96 | 1.96 | 14271 | 28330 |
| data/terrain | 3 (2) | 1.12 | 1.12 | 3.76 | 52 | 18553 |
| data/signs | 3 (0) | 0.84 | 0.90 | 1.12 | 12578 | 22684 |
| assets (js/css) | 91 (89) | 0.80 | 2.26 | 2.26 | 51 | 18502 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 3155 | 6977 |
| data/grass | 4 (0) | 0.44 | 0.44 | 9.43 | 12805 | 23105 |
| data/water | 7 (6) | 0.42 | 0.42 | 3.61 | 339 | 14034 |
| data/people | 1 (0) | 0.36 | 0.36 | 0.78 | 12578 | 14128 |
| data/trees | 1 (1) | 0.21 | 0.21 | 0.22 | 339 | 2180 |
| data/traffic | 6 (2) | 0.21 | 0.59 | 0.59 | 340 | 13880 |
| data/walls | 2 (1) | 0.15 | 0.15 | 0.57 | 340 | 20760 |
| data/props | 2 (1) | 0.12 | 0.27 | 0.27 | 340 | 13895 |
| data/hero-ouchy | 1 (1) | 0.11 | 0.42 | 0.42 | 340 | 2171 |
| data/metro | 3 (1) | 0.09 | 0.26 | 0.26 | 340 | 20974 |
| data/rail | 2 (1) | 0.08 | 0.11 | 0.29 | 340 | 12932 |
| data/hero-stfrancois | 1 (1) | 0.04 | 0.19 | 0.19 | 340 | 1960 |
| data/hero-flon | 2 (2) | 0.03 | 0.04 | 0.04 | 340 | 2113 |
| data/boats | 1 (0) | 0.02 | 0.07 | 0.07 | 12578 | 12721 |
| data/heroes | 1 (1) | 0.02 | 0.08 | 0.08 | 340 | 1561 |
| data/hero-gare | 1 (1) | 0.01 | 0.06 | 0.06 | 340 | 1826 |
| data/hero-palud | 1 (1) | 0.01 | 0.03 | 0.03 | 340 | 1902 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 339 | 1377 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 340 | 1432 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 49 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 2577 | 14270 |
| data/hero-lakeside | 1 (1) | 0.00 | 0.00 | 0.00 | 340 | 2009 |

### Longest main-thread tasks (> 50 ms)

474 ms @ 2513 · 250 ms @ 12584 · 119 ms @ 11365 · 63 ms @ 12852 · 61 ms @ 12934 · 60 ms @ 18643 · 59 ms @ 2987 · 59 ms @ 3382 · 59 ms @ 7027 · 56 ms @ 30514 · 55 ms @ 11306 · 52 ms @ 13072

## Size audit (files in the build)

| file | on disk | raw | gzip -9 | brotli 11 |
|---|---:|---:|---:|---:|
| data/terrain/height.bin | 3.75 | 3.75 | 2.33 | 1.71 |
| data/roads/roads.json | 1.92 | 1.92 | 0.34 | 0.27 |
| data/roads/areas.bin.gz | 1.05 | 2.81 | 1.15 | 0.74 |
| data/buildings/buildings.bin.gz | 4.39 | 5.28 | 4.39 | 3.93 |
| data/buildings/footprints.bin.gz | 0.39 | 0.58 | 0.39 | 0.32 |
| data/horizon/ring.webp | 1.04 | 1.04 | 1.04 | 1.04 |
| data/horizon/far.webp | 0.51 | 0.51 | 0.51 | 0.51 |
| data/horizon/buildings.bin.gz | 0.75 | 1.05 | 0.75 | 0.60 |
| data/horizon/far.bin.gz | 0.35 | 0.45 | 0.35 | 0.33 |
| data/horizon/ring.bin.gz | 0.18 | 0.24 | 0.18 | 0.17 |
| data/imagery/overview.webp | 0.74 | 0.74 | 0.74 | 0.74 |
| data/props/props.json | 0.14 | 0.14 | 0.06 | 0.04 |
| data/roads/bridges.json | 0.17 | 0.17 | 0.05 | 0.03 |
| imagery/low (120 files) | 1.86 | | | |
| imagery/high (120 files, streamed) | 18.34 | | | |

<!-- OPPORTUNITIES -->
