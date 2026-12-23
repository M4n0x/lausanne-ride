# Load-time benchmark

2026-12-23T09:11:55.605Z · Chromium 161.0.8219.4 · GPU (ANGLE Metal) · cold cache, fresh context per run · median of 1 runs
Build: `/tmp/ca-r5` · served by tools/static-server.mjs (GitHub Pages-like: gzip text only, no-store)

## Headline (median)

| metric | 25mbit | 10mbit |
|---|---:|---:|
| loading screen painted (FCP) | 0.28 s | 0.42 s |
| `__game.ready` | 5.04 s | 11.51 s |
| **first flyover frame** (goal < 20 s) | **5.17 s** | **11.63 s** |
| visually complete (requests of first 10 s of flyover done) | — | 29.47 s |
| last byte before ready → ready (main-thread tail) | 0.32 s | 0.30 s |
| transferred before ready | 13.65 MB (187 req) | 13.65 MB (187 req) |
| transferred total (to visually complete) | 37.05 MB | 35.91 MB |
| decoded total (HTTP) / after app gunzip | 43.12 / 72.68 MB | 41.98 / 62.55 MB |
| long tasks before ready (count / ms) | 7 / 586 ms | 7 / 869 ms |
| long tasks in flyover window (count / ms) | 6 / 352 ms | 5 / 284 ms |
| flyover frame interval median / p95 / max | 16.7 / 25.2 / 90.3 ms | 16.7 / 22.6 / 79.7 ms |
| frames > 50 ms in flyover window | 7 | 6 |
| render() CPU median / p95 | 0 / 0.1 ms | 0 / 0.1 ms |
| JS heap at ready / after window | 969.7 / 1057.5 MB | 552.9 / 1043.5 MB |
| draw calls / triangles at t=0 flyover frame | 1 / 0.00 M | 1 / 0.00 M |

Per-run values (ready / first frame / visually complete):

- 25mbit: 5.04 s / 5.17 s / —
- 10mbit: 11.51 s / 11.63 s / 29.47 s

## Waterfall — 25mbit (25 Mbit/s down / 5 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 523, ready 4865

- layers: buildings 4137, roads 2618, terrain 2481, water 1423, horizon 1124, hero-lakeside 975, hero-stfrancois 963, hero-flon 935, clouds 858, hero-palud 842, trees 769, walls 671, hero-gare 601, hero-ouchy 569, heroes 527, landmarks 479, props 477, docks 205, boats 134, sky 131, rail 36, metro 36, traffic 36, people 36, grass 36, signs 36, audio 36
- colliders: buildings 1121, props 1075, trees 769, walls 671, hero-lakeside 634, hero-flon 631, hero-palud 611, hero-stfrancois 607, hero-gare 601, hero-ouchy 557, heroes 527, rail 527, roads 307, docks 205, traffic 62, metro 62

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 754.3 | 1182.1 | 4719.6 | 4386 | 4386 | 5283 |  | pre-ready |
| data/terrain/height.a172b108.gz | 156.2 | 198.4 | 723.6 | 1121 | 1120 | 3750 |  | pre-ready |
| data/roads/areas.bin.gz | 754.5 | 1185.3 | 2755.9 | 1055 | 1055 | 2806 |  | pre-ready |
| data/horizon/ring.webp | 5207.8 | 5698.3 | 7313.5 | 1045 | 1045 |  |  |  |
| data/horizon/buildings.bin.gz | 5207.9 | 5698.9 | 6834 | 748 | 748 | 1047 |  |  |
| data/imagery/overview.webp | 1425.9 | 1928.4 | 3134.2 | 739 | 739 |  |  | pre-ready |
| data/signs/atlas.webp | 5513.3 | 5902.7 | 7014 | 689 | 689 |  |  |  |
| data/materials/trees-foliage/albedo.webp | 5678.4 | 8354.6 | 9281.1 | 591 | 591 |  |  |  |
| data/imagery/low-atlas/1.webp | 6852.2 | 7056.7 | 8083.9 | 580 | 580 |  |  |  |
| data/buildings/details.bin.gz | 7077.4 | 7326.5 | 8308.1 | 575 | 574 | 1354 |  |  |
| data/imagery/low-atlas/0.webp | 6852.1 | 6986.6 | 7998.5 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 6852.2 | 7226.6 | 8229.4 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 7427 | 10169 | 10933.2 | 509 | 508 |  |  |  |
| data/grass/mask.bin.gz | 5728.8 | 8385.8 | 9067.9 | 387 | 387 | 9375 |  |  |
| data/grass/mask.bin.gz | 10021.2 | 10975.9 | 11490 | 387 | 387 | 9375 |  |  |
| data/buildings/footprints.bin.gz | 754.4 | 1182.5 | 1816.6 | 385 | 385 | 580 |  | pre-ready |
| data/materials/facade-plaster/normal.webp | 1880.5 | 2956.5 | 3509 | 363 | 363 |  |  | pre-ready |
| data/people/people.bin.gz | 5042.1 | 5093.6 | 5657.5 | 359 | 359 | 775 |  |  |
| data/horizon/far.bin.gz | 7427.2 | 8041.2 | 8563.5 | 354 | 354 | 451 |  |  |
| data/materials/road-asphalt/normal.webp | 6206.6 | 9385.7 | 9954 | 354 | 353 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/high/5_10.webp | 38095.1 | 38143 | 38144.5 | 5 | 5 |  |  |  |
| data/imagery/high/5_9.webp | 36029.2 | 36078.9 | 36108.8 | 93 | 93 |  |  |  |
| data/imagery/high/5_8.webp | 34761.9 | 34804.1 | 34864.1 | 189 | 188 |  |  |  |
| data/imagery/high/6_9.webp | 12501.4 | 12542.7 | 12591.7 | 152 | 152 |  |  |  |
| data/imagery/high/6_8.webp | 12361.5 | 12403.4 | 12543.2 | 185 | 185 |  |  |  |
| data/imagery/high/6_5.webp | 12233.8 | 12274.6 | 12511.5 | 202 | 202 |  |  |  |
| data/imagery/high/6_6.webp | 12234.3 | 12275.6 | 12510 | 199 | 199 |  |  |  |
| data/imagery/high/6_7.webp | 12241.8 | 12283.9 | 12499 | 180 | 180 |  |  |  |
| data/imagery/high/7_4.webp | 12191.5 | 12233 | 12361.2 | 185 | 185 |  |  |  |
| data/imagery/high/3_0.webp | 11987.6 | 12029.5 | 12241.7 | 184 | 184 |  |  |  |
| data/imagery/high/7_0.webp | 11982.6 | 12024.2 | 12234.1 | 177 | 177 |  |  |  |
| data/imagery/high/6_0.webp | 11962.1 | 12003.2 | 12229.7 | 205 | 205 |  |  |  |
| data/imagery/high/7_1.webp | 11955.9 | 11997.7 | 12191.3 | 180 | 180 |  |  |  |
| data/imagery/high/7_3.webp | 11734.6 | 11776.5 | 11987.3 | 198 | 198 |  |  |  |
| data/imagery/high/7_2.webp | 11728.9 | 11770.2 | 11979.6 | 180 | 180 |  |  |  |
| data/imagery/high/4_0.webp | 11701 | 11744.9 | 11961.8 | 192 | 192 |  |  |  |
| data/imagery/high/6_4.webp | 11702.9 | 11745.4 | 11955.6 | 185 | 185 |  |  |  |
| data/imagery/high/5_0.webp | 11476.7 | 11518.3 | 11734.3 | 204 | 203 |  |  |  |
| data/imagery/high/6_1.webp | 11475.4 | 11516.8 | 11728.6 | 186 | 186 |  |  |  |
| data/imagery/high/6_2.webp | 11451.9 | 11492.9 | 11702.6 | 184 | 183 |  |  |  |

### Requests gating ready (last to finish before ready at 5038 ms)

Network for the ready path ends at 4721 ms; the remaining 317 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/materials/ground-grass/albedo.webp | 4467.8 | 4509.8 | 4720.5 | 263 | 263 |  |  | pre-ready |
| data/buildings/buildings.bin.gz | 754.3 | 1182.1 | 4719.6 | 4386 | 4386 | 5283 |  | pre-ready |
| data/materials/ground-grass/normal.webp | 4468 | 4510.5 | 4605.9 | 84 | 84 |  |  | pre-ready |
| data/materials/ground-grass/orm.webp | 4468.1 | 4511.3 | 4574.7 | 51 | 50 |  |  | pre-ready |
| data/materials/ground-grass/source.json | 4425.2 | 4466.6 | 4467 | 1 | 0 |  | gzip | pre-ready |
| data/materials/ground-gravel/albedo.webp | 1941.1 | 3633.8 | 3779.7 | 164 | 164 |  |  | pre-ready |
| data/materials/ground-gravel/normal.webp | 1941.2 | 3642.4 | 3739.9 | 89 | 89 |  |  | pre-ready |
| data/materials/ground-gravel/orm.webp | 1941.2 | 3656.8 | 3704.9 | 39 | 38 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/normal.webp | 1906.5 | 3557 | 3627.6 | 56 | 55 |  |  | pre-ready |
| data/materials/road-granite/albedo.webp | 1902.2 | 3514.3 | 3617.5 | 93 | 92 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/orm.webp | 1906.5 | 3591.6 | 3615.1 | 17 | 17 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/albedo.webp | 1906.5 | 3555.1 | 3601.2 | 29 | 29 |  |  | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 69 (0) | 10.43 | 10.41 | 10.41 | 5049 | 38145 |
| data/materials | 120 (59) | 8.32 | 8.30 | 8.30 | 1282 | 11165 |
| data/buildings | 5 (3) | 5.39 | 5.39 | 7.27 | 190 | 8308 |
| data/horizon | 6 (2) | 2.84 | 2.84 | 3.30 | 190 | 10933 |
| data/roads | 8 (6) | 2.05 | 5.31 | 7.51 | 190 | 9691 |
| data/imagery/low-atlas | 4 (0) | 1.84 | 1.84 | 1.84 | 6852 | 8229 |
| data/terrain | 3 (2) | 1.12 | 1.13 | 3.76 | 50 | 9114 |
| data/signs | 3 (0) | 0.84 | 0.90 | 1.12 | 5042 | 7014 |
| data/grass | 5 (0) | 0.82 | 0.82 | 18.81 | 5174 | 11490 |
| assets (js/css) | 91 (89) | 0.80 | 2.24 | 2.24 | 49 | 9106 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 1426 | 3134 |
| data/water | 7 (6) | 0.42 | 0.42 | 3.61 | 190 | 5638 |
| data/people | 1 (0) | 0.36 | 0.36 | 0.78 | 5042 | 5658 |
| data/trees | 1 (1) | 0.21 | 0.21 | 0.22 | 190 | 1114 |
| data/traffic | 6 (2) | 0.21 | 0.59 | 0.59 | 190 | 5637 |
| data/walls | 2 (1) | 0.14 | 0.14 | 0.54 | 190 | 9929 |
| data/props | 2 (1) | 0.12 | 0.27 | 0.27 | 190 | 5656 |
| data/hero-ouchy | 1 (1) | 0.11 | 0.42 | 0.42 | 190 | 1163 |
| data/metro | 3 (1) | 0.09 | 0.26 | 0.26 | 190 | 10021 |
| data/rail | 2 (1) | 0.08 | 0.11 | 0.29 | 190 | 5206 |
| data/hero-stfrancois | 1 (1) | 0.04 | 0.19 | 0.19 | 190 | 1137 |
| data/hero-flon | 2 (2) | 0.03 | 0.04 | 0.04 | 190 | 1164 |
| data/boats | 1 (0) | 0.02 | 0.07 | 0.07 | 5042 | 5135 |
| data/hero-gare | 1 (1) | 0.01 | 0.06 | 0.06 | 190 | 1106 |
| data/hero-palud | 1 (1) | 0.01 | 0.03 | 0.03 | 190 | 1101 |
| data/heroes | 1 (1) | 0.01 | 0.02 | 0.02 | 190 | 991 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 190 | 944 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 190 | 978 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 47 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 791 | 6852 |
| data/hero-lakeside | 1 (1) | 0.00 | 0.00 | 0.00 | 190 | 1155 |

### Longest main-thread tasks (> 50 ms)

159 ms @ 1073 · 157 ms @ 5046 · 107 ms @ 4895 · 92 ms @ 969 · 71 ms @ 4820 · 71 ms @ 5300 · 61 ms @ 5220 · 60 ms @ 7367 · 55 ms @ 735 · 55 ms @ 5402 · 54 ms @ 5459 · 51 ms @ 1472

Errors: `visually complete: 1 requests still pending after settle timeout`


## Waterfall — 10mbit (10 Mbit/s down / 2 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 2128, ready 11193

- layers: buildings 8849, roads 5258, terrain 4548, water 1490, clouds 986, sky 897, hero-lakeside 834, hero-stfrancois 830, hero-flon 765, hero-palud 651, hero-ouchy 451, horizon 446, hero-gare 437, docks 433, props 433, walls 433, landmarks 433, heroes 433, trees 111, audio 42, boats 41, rail 41, metro 41, traffic 41, people 41, grass 41, signs 41
- colliders: buildings 1693, props 1520, roads 437, docks 437, walls 437, heroes 437, rail 437, hero-ouchy 437, hero-gare 437, hero-stfrancois 437, hero-palud 437, hero-flon 437, hero-lakeside 437, trees 426, traffic 42, metro 42

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 2507.6 | 2551.1 | 11201.9 | 4386 | 4386 | 5283 |  | pre-ready |
| data/terrain/height.a172b108.gz | 185.1 | 229 | 2470.8 | 1121 | 1120 | 3750 |  | pre-ready |
| data/roads/areas.bin.gz | 2507.8 | 2553.4 | 7191.1 | 1055 | 1055 | 2806 |  | pre-ready |
| data/horizon/ring.webp | 11663.7 | 12951.4 | 17581.8 | 1045 | 1045 |  |  |  |
| data/horizon/buildings.bin.gz | 11663.8 | 12959.8 | 16289.9 | 748 | 748 | 1047 |  |  |
| data/imagery/overview.webp | 3124 | 3593.8 | 6947.9 | 739 | 739 |  |  | pre-ready |
| data/signs/atlas.webp | 12156.1 | 17683 | 20848.7 | 689 | 689 |  |  |  |
| data/materials/trees-foliage/albedo.webp | 12871 | 20546.2 | 23189.9 | 591 | 591 |  |  |  |
| data/imagery/low-atlas/1.webp | 13200.3 | 13720.6 | 16443.4 | 580 | 580 |  |  |  |
| data/buildings/details.bin.gz | 13519.5 | 16132.6 | 18706.6 | 575 | 574 | 1354 |  |  |
| data/imagery/low-atlas/0.webp | 13200.3 | 13310.2 | 16012.5 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 13200.3 | 13828.6 | 16502.3 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 17698.8 | 27970.6 | 29465.9 | 509 | 508 |  |  |  |
| data/grass/mask.bin.gz | 12876.2 | 20700.9 | 22477.1 | 387 | 387 | 9375 |  |  |
| data/buildings/footprints.bin.gz | 2507.8 | 2552.2 | 4145.6 | 385 | 385 | 580 |  | pre-ready |
| data/materials/facade-plaster/normal.webp | 3413.8 | 6821.8 | 8363.9 | 363 | 363 |  |  | pre-ready |
| data/people/people.bin.gz | 11506.1 | 11559.4 | 13051 | 359 | 359 | 775 |  |  |
| data/horizon/far.bin.gz | 17698.9 | 18587.8 | 20205.5 | 354 | 354 | 451 |  |  |
| data/materials/road-asphalt/normal.webp | 13152.8 | 23493.4 | 25114.7 | 354 | 353 |  |  |  |
| data/roads/roads.json | 2508.5 | 2555.6 | 3999.5 | 352 | 1922 |  | gzip | pre-ready |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/horizon/far.webp | 17698.8 | 27970.6 | 29465.9 | 509 | 508 |  |  |  |
| data/imagery/high/6_9.webp | 29009.1 | 29055.5 | 29366.2 | 152 | 152 |  |  |  |
| data/imagery/high/6_8.webp | 26497.6 | 28465 | 29218.6 | 185 | 185 |  |  |  |
| data/materials/ground-asphalt/albedo.webp | 16639.3 | 27663.4 | 29116.6 | 322 | 322 |  |  |  |
| data/imagery/high/6_6.webp | 26310.2 | 28155.4 | 29077.1 | 199 | 199 |  |  |  |
| data/imagery/high/6_7.webp | 26381.1 | 28214.2 | 29056.7 | 180 | 180 |  |  |  |
| data/imagery/high/6_5.webp | 25821.7 | 28069 | 29008.8 | 202 | 202 |  |  |  |
| data/materials/ground-forest/albedo.webp | 16591.3 | 27018.9 | 28418.4 | 320 | 319 |  |  |  |
| data/materials/ground-concrete/albedo.webp | 16631.8 | 27587.7 | 28167.5 | 134 | 134 |  |  |  |
| data/materials/ground-asphalt/orm.webp | 16639.4 | 27865.2 | 28108.6 | 54 | 54 |  |  |  |
| data/materials/ground-asphalt/normal.webp | 16639.4 | 27793 | 28022.3 | 52 | 52 |  |  |  |
| data/materials/ground-rock/albedo.webp | 16593.9 | 27277.1 | 27923.9 | 151 | 151 |  |  |  |
| data/materials/ground-concrete/normal.webp | 16631.8 | 27602.2 | 27818.3 | 50 | 50 |  |  |  |
| data/materials/ground-concrete/orm.webp | 16631.9 | 27629.8 | 27746.2 | 26 | 25 |  |  |  |
| data/materials/ground-rock/normal.webp | 16594 | 27347.6 | 27616.6 | 65 | 65 |  |  |  |
| data/materials/ground-rock/orm.webp | 16594 | 27505 | 27584.2 | 21 | 21 |  |  |  |
| data/materials/ground-forest/normal.webp | 16591.4 | 27075.1 | 27556.6 | 111 | 111 |  |  |  |
| data/materials/ground-forest/orm.webp | 16591.4 | 27206.2 | 27495.4 | 65 | 65 |  |  |  |
| data/materials/road-setts/normal.webp | 13170.4 | 26356.6 | 27459.5 | 258 | 258 |  |  |  |
| data/imagery/low-atlas/3.webp | 15660.1 | 26795.8 | 27301.1 | 118 | 118 |  |  |  |

### Requests gating ready (last to finish before ready at 11506 ms)

Network for the ready path ends at 11202 ms; the remaining 304 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 2507.6 | 2551.1 | 11201.9 | 4386 | 4386 | 5283 |  | pre-ready |
| data/materials/ground-grass/albedo.webp | 5856.7 | 8242.6 | 8949.5 | 263 | 263 |  |  | pre-ready |
| data/materials/ground-gravel/albedo.webp | 3611 | 8050.6 | 8719.1 | 164 | 164 |  |  | pre-ready |
| data/materials/ground-grass/normal.webp | 5856.8 | 8378.2 | 8704.8 | 84 | 84 |  |  | pre-ready |
| data/materials/ground-grass/orm.webp | 5856.9 | 8410.6 | 8624.3 | 51 | 50 |  |  | pre-ready |
| data/materials/ground-gravel/normal.webp | 3611.1 | 8105.8 | 8498.3 | 89 | 89 |  |  | pre-ready |
| data/materials/facade-plaster/normal.webp | 3413.8 | 6821.8 | 8363.9 | 363 | 363 |  |  | pre-ready |
| data/materials/ground-gravel/orm.webp | 3611.1 | 8161 | 8332.7 | 39 | 38 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/normal.webp | 3548.8 | 7959.4 | 8195.5 | 56 | 55 |  |  | pre-ready |
| data/materials/road-granite/albedo.webp | 3510.3 | 7729 | 8114.3 | 93 | 92 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/orm.webp | 3548.8 | 7987 | 8059.1 | 17 | 17 |  |  | pre-ready |
| data/materials/hero-lakeside-brick/albedo.webp | 3548.8 | 7883.8 | 8003.8 | 29 | 29 |  |  | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 57 (0) | 9.56 | 9.55 | 9.55 | 11513 | 29366 |
| data/materials | 120 (59) | 8.32 | 8.30 | 8.30 | 2941 | 29117 |
| data/buildings | 5 (3) | 5.39 | 5.39 | 7.27 | 334 | 18707 |
| data/horizon | 6 (2) | 2.84 | 2.84 | 3.30 | 334 | 29466 |
| data/roads | 8 (6) | 2.05 | 5.31 | 7.51 | 334 | 18932 |
| data/imagery/low-atlas | 5 (0) | 1.96 | 1.96 | 1.96 | 13200 | 27301 |
| data/terrain | 3 (2) | 1.12 | 1.13 | 3.76 | 51 | 16727 |
| data/signs | 3 (0) | 0.84 | 0.90 | 1.12 | 11506 | 20849 |
| assets (js/css) | 91 (89) | 0.80 | 2.24 | 2.24 | 49 | 16675 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 3124 | 6948 |
| data/grass | 4 (0) | 0.44 | 0.44 | 9.43 | 11631 | 22477 |
| data/water | 7 (6) | 0.42 | 0.42 | 3.61 | 334 | 12971 |
| data/people | 1 (0) | 0.36 | 0.36 | 0.78 | 11506 | 13051 |
| data/trees | 1 (1) | 0.21 | 0.21 | 0.22 | 334 | 2156 |
| data/traffic | 6 (2) | 0.21 | 0.59 | 0.59 | 334 | 12817 |
| data/walls | 2 (1) | 0.14 | 0.14 | 0.54 | 334 | 19866 |
| data/props | 2 (1) | 0.12 | 0.27 | 0.27 | 334 | 12831 |
| data/hero-ouchy | 1 (1) | 0.11 | 0.42 | 0.42 | 334 | 2143 |
| data/metro | 3 (1) | 0.09 | 0.26 | 0.26 | 334 | 20624 |
| data/rail | 2 (1) | 0.08 | 0.11 | 0.29 | 334 | 11869 |
| data/hero-stfrancois | 1 (1) | 0.04 | 0.19 | 0.19 | 334 | 1920 |
| data/hero-flon | 2 (2) | 0.03 | 0.04 | 0.04 | 334 | 2072 |
| data/boats | 1 (0) | 0.02 | 0.07 | 0.07 | 11506 | 11658 |
| data/hero-gare | 1 (1) | 0.01 | 0.06 | 0.06 | 334 | 1787 |
| data/hero-palud | 1 (1) | 0.01 | 0.03 | 0.03 | 334 | 1862 |
| data/heroes | 1 (1) | 0.01 | 0.02 | 0.02 | 334 | 1490 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 334 | 1368 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 334 | 1422 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 48 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 2549 | 13200 |
| data/hero-lakeside | 1 (1) | 0.00 | 0.00 | 0.00 | 334 | 1969 |

### Longest main-thread tasks (> 50 ms)

474 ms @ 2485 · 146 ms @ 11512 · 108 ms @ 11361 · 68 ms @ 11288 · 61 ms @ 11748 · 60 ms @ 11938 · 60 ms @ 17639 · 59 ms @ 3346 · 57 ms @ 6998 · 53 ms @ 11676 · 52 ms @ 4149 · 51 ms @ 3947

## Size audit (files in the build)

| file | on disk | raw | gzip -9 | brotli 11 |
|---|---:|---:|---:|---:|
| data/terrain/height.bin | 3.75 | 3.75 | 2.33 | 1.69 |
| data/roads/roads.json | 1.92 | 1.92 | 0.34 | 0.27 |
| data/roads/areas.bin.gz | 1.05 | 2.81 | 1.15 | 0.74 |
| data/buildings/buildings.bin.gz | 4.39 | 5.28 | 4.39 | 3.92 |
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
