# Load-time benchmark

2026-12-22T22:47:19.941Z · Chromium 161.0.8219.4 · GPU (ANGLE Metal) · cold cache, fresh context per run · median of 2 runs
Build: `/tmp/perf-dist` · served by tools/static-server.mjs (GitHub Pages-like: gzip text only, no-store)

## Headline (median)

| metric | 25mbit | 10mbit |
|---|---:|---:|
| loading screen painted (FCP) | 0.26 s | 0.41 s |
| `__game.ready` | 3.55 s | 8.28 s |
| **first flyover frame** (goal < 20 s) | **3.64 s** | **8.36 s** |
| visually complete (requests of first 10 s of flyover done) | — | 27.09 s |
| last byte before ready → ready (main-thread tail) | 0.23 s | 0.23 s |
| transferred before ready | 9.76 MB (109 req) | 9.76 MB (109 req) |
| transferred total (to visually complete) | 33.85 MB | 33.10 MB |
| decoded total (HTTP) / after app gunzip | 37.35 / 56.75 MB | 36.59 / 56.00 MB |
| long tasks before ready (count / ms) | 2.5 / 227 ms | 3 / 378 ms |
| long tasks in flyover window (count / ms) | 4.5 / 257 ms | 4 / 227 ms |
| flyover frame interval median / p95 / max | 16.700000000000003 / 25.05 / 75.5 ms | 16.6 / 20.25 / 75.65 ms |
| frames > 50 ms in flyover window | 6 | 6 |
| render() CPU median / p95 | 0 / 0.1 ms | 0 / 0.1 ms |
| JS heap at ready / after window | 411.5 / 610.3 MB | 386.9 / 622.55 MB |
| draw calls / triangles at t=0 flyover frame | 1 / 0.00 M | 1 / 0.00 M |

Per-run values (ready / first frame / visually complete):

- 25mbit: 3.55 s / 3.65 s / — · 3.55 s / 3.63 s / —
- 10mbit: 8.28 s / 8.36 s / 27.09 s · 8.28 s / 8.36 s / 27.09 s

## Waterfall — 25mbit (25 Mbit/s down / 5 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 465, ready 3384

- layers: buildings 2736, roads 1794, terrain 1690, water 998, horizon 714, clouds 528, sky 430, trees 396, heroes 325, props 220, landmarks 102, docks 97, boats 30, rail 30, metro 30, traffic 30, people 30, grass 30, signs 30, audio 30
- colliders: props 873, buildings 843, trees 396, heroes 325, rail 325, docks 97, roads 86, traffic 30, metro 30

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 684.7 | 820.1 | 3313.3 | 4247 | 4247 | 5082 |  | pre-ready |
| data/terrain/height.d6ae57e1.gz | 147.6 | 190.4 | 652.7 | 1072 | 1072 | 3750 |  | pre-ready |
| data/horizon/ring.webp | 3662.4 | 4173.4 | 5794.4 | 1045 | 1045 |  |  |  |
| data/roads/areas.bin.gz | 684.8 | 850.8 | 2100.8 | 767 | 767 | 2112 |  | pre-ready |
| data/horizon/buildings.bin.gz | 3662.5 | 4184.9 | 5352.8 | 748 | 748 | 1047 |  |  |
| data/imagery/overview.webp | 1034.4 | 1285.7 | 2286.5 | 739 | 739 |  |  | pre-ready |
| data/signs/atlas.webp | 3929.4 | 4374.5 | 5490.5 | 689 | 689 |  |  |  |
| data/imagery/low-atlas/1.webp | 5341.8 | 5533.2 | 6545.6 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 5341.7 | 5445.4 | 6458.7 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 5341.8 | 5657.1 | 6603.3 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 5906.8 | 8598 | 9403.5 | 509 | 508 |  |  |  |
| data/materials/trees-foliage/albedo.webp | 4137.9 | 6670.4 | 7498.4 | 501 | 500 |  |  |  |
| data/buildings/footprints.bin.gz | 684.8 | 831.6 | 1475.8 | 397 | 397 | 600 |  | pre-ready |
| data/grass/mask.bin.gz | 4164 | 6676.6 | 7341.9 | 396 | 395 | 9375 |  |  |
| data/materials/facade-plaster/normal.webp | 5927.8 | 8647.5 | 9223 | 363 | 363 |  |  |  |
| data/roads/roads.json | 685.5 | 895 | 1482.5 | 359 | 1966 |  | gzip | pre-ready |
| data/people/people.bin.gz | 3549.9 | 3601.7 | 4146.4 | 355 | 355 | 779 |  |  |
| data/horizon/far.bin.gz | 5906.9 | 6500.9 | 6958 | 354 | 354 | 451 |  |  |
| data/materials/road-asphalt/normal.webp | 4678.4 | 7693.2 | 8282.2 | 354 | 353 |  |  |  |
| data/materials/road-pavers/normal.webp | 4694.8 | 7820.4 | 8387.8 | 347 | 347 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/imagery/high/5_10.webp | 36587.3 | 36628.7 | 36630.1 | 5 | 5 |  |  |  |
| data/imagery/high/5_9.webp | 34539.1 | 34588.6 | 34618.5 | 93 | 93 |  |  |  |
| data/imagery/high/5_8.webp | 33272 | 33322.4 | 33382.9 | 189 | 188 |  |  |  |
| data/imagery/high/6_9.webp | 11190.9 | 11231.8 | 11285.2 | 152 | 152 |  |  |  |
| data/imagery/high/6_8.webp | 11009 | 11050.8 | 11240.9 | 185 | 185 |  |  |  |
| data/imagery/high/6_7.webp | 10996.4 | 11037.8 | 11229.9 | 180 | 180 |  |  |  |
| data/imagery/high/6_6.webp | 10945.1 | 10987 | 11199.2 | 199 | 199 |  |  |  |
| data/imagery/high/6_5.webp | 10934.1 | 10975.5 | 11190.6 | 202 | 202 |  |  |  |
| data/imagery/high/7_4.webp | 10765.4 | 10807.5 | 11004.8 | 185 | 185 |  |  |  |
| data/imagery/high/3_0.webp | 10759.5 | 10800.8 | 10996.1 | 184 | 184 |  |  |  |
| data/imagery/high/7_0.webp | 10718 | 10759.8 | 10944.8 | 177 | 177 |  |  |  |
| data/imagery/high/6_0.webp | 10681 | 10722.5 | 10933.7 | 205 | 205 |  |  |  |
| data/imagery/high/7_1.webp | 10523.2 | 10565.1 | 10765.2 | 180 | 180 |  |  |  |
| data/imagery/high/7_3.webp | 10501 | 10542.5 | 10759.1 | 198 | 198 |  |  |  |
| data/imagery/high/7_2.webp | 10483.3 | 10524.2 | 10717.8 | 180 | 180 |  |  |  |
| data/imagery/high/6_4.webp | 10456.8 | 10498.3 | 10680.8 | 185 | 185 |  |  |  |
| data/imagery/high/4_0.webp | 10277 | 10318.8 | 10520.9 | 192 | 192 |  |  |  |
| data/imagery/high/5_0.webp | 10237.4 | 10279 | 10500.8 | 204 | 203 |  |  |  |
| data/imagery/high/6_1.webp | 10228.9 | 10270.4 | 10483 | 186 | 186 |  |  |  |
| data/imagery/high/6_2.webp | 10212.5 | 10253.6 | 10454.7 | 184 | 183 |  |  |  |

### Requests gating ready (last to finish before ready at 3550 ms)

Network for the ready path ends at 3313 ms; the remaining 236 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 684.7 | 820.1 | 3313.3 | 4247 | 4247 | 5082 |  | pre-ready |
| data/imagery/overview.webp | 1034.4 | 1285.7 | 2286.5 | 739 | 739 |  |  | pre-ready |
| data/materials/roof-tiles/orm.webp | 1243.3 | 2089.2 | 2182.4 | 93 | 92 |  |  | pre-ready |
| data/materials/roof-tiles/normal.webp | 1243.3 | 2007.7 | 2101.6 | 57 | 56 |  |  | pre-ready |
| data/roads/areas.bin.gz | 684.8 | 850.8 | 2100.8 | 767 | 767 | 2112 |  | pre-ready |
| data/materials/facade-molasse/orm.webp | 1166.1 | 1716.3 | 2080.1 | 215 | 215 |  |  | pre-ready |
| data/materials/roof-tiles/albedo.webp | 1243.3 | 1985.1 | 2047 | 35 | 34 |  |  | pre-ready |
| data/materials/facade-molasse/normal.webp | 1166.1 | 1570.9 | 1964.5 | 229 | 229 |  |  | pre-ready |
| data/materials/road-wood/orm.webp | 1205.9 | 1919.8 | 1942.9 | 13 | 13 |  |  | pre-ready |
| data/materials/road-wood/normal.webp | 1205.8 | 1845.4 | 1877.1 | 18 | 18 |  |  | pre-ready |
| data/materials/road-wood/albedo.webp | 1205.8 | 1773.9 | 1802.7 | 15 | 15 |  |  | pre-ready |
| data/materials/facade-molasse/albedo.webp | 1166.1 | 1539.6 | 1731.2 | 112 | 112 |  |  | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 69 (0) | 10.43 | 10.41 | 10.41 | 3556 | 36630 |
| data/materials | 92 (15) | 7.43 | 7.42 | 7.42 | 1010 | 9982 |
| data/buildings | 4 (3) | 4.98 | 4.98 | 6.85 | 178 | 6532 |
| data/horizon | 6 (2) | 2.84 | 2.84 | 3.30 | 178 | 9404 |
| data/imagery/low-atlas | 4 (0) | 1.84 | 1.84 | 1.84 | 5342 | 6603 |
| data/roads | 5 (5) | 1.18 | 2.90 | 4.24 | 178 | 2101 |
| data/terrain | 2 (2) | 1.07 | 1.07 | 3.75 | 51 | 653 |
| data/signs | 3 (0) | 0.85 | 0.91 | 1.16 | 3550 | 5491 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 1034 | 2287 |
| assets (js/css) | 65 (64) | 0.56 | 1.65 | 1.65 | 49 | 853 |
| data/grass | 3 (0) | 0.46 | 0.46 | 9.45 | 3634 | 7342 |
| data/water | 7 (6) | 0.42 | 0.42 | 3.61 | 178 | 4132 |
| data/people | 1 (0) | 0.35 | 0.35 | 0.78 | 3550 | 4146 |
| data/trees | 1 (1) | 0.25 | 0.25 | 0.27 | 178 | 959 |
| data/traffic | 6 (2) | 0.22 | 0.61 | 0.61 | 179 | 4103 |
| data/rail | 2 (1) | 0.08 | 0.11 | 0.29 | 178 | 3715 |
| data/props | 1 (1) | 0.06 | 0.15 | 0.15 | 178 | 779 |
| data/metro | 2 (1) | 0.06 | 0.17 | 0.17 | 178 | 4231 |
| data/boats | 1 (0) | 0.01 | 0.04 | 0.04 | 3550 | 3624 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 178 | 737 |
| data/heroes | 1 (1) | 0.00 | 0.01 | 0.01 | 178 | 776 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 178 | 739 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 47 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 715 | 5341 |

### Longest main-thread tasks (> 50 ms)

115 ms @ 791 · 105 ms @ 3553 · 93 ms @ 3422 · 60 ms @ 3680 · 60 ms @ 5846 · 59 ms @ 3820 · 56 ms @ 10354 · 50 ms @ 1479

Errors: `visually complete: 1 requests still pending after settle timeout`


## Waterfall — 10mbit (10 Mbit/s down / 2 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 1692, ready 7963

- layers: buildings 6079, roads 3535, terrain 3351, water 954, clouds 491, sky 415, horizon 217, landmarks 215, heroes 215, docks 214, props 214, trees 68, boats 30, rail 30, metro 30, traffic 30, people 30, grass 30, signs 30, audio 30
- colliders: buildings 1809, props 1628, roads 215, docks 215, heroes 215, rail 215, trees 213, traffic 30, metro 30

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 2072.8 | 2117.7 | 8042.2 | 4247 | 4247 | 5082 |  | pre-ready |
| data/terrain/height.d6ae57e1.gz | 180.2 | 224.1 | 2036.1 | 1072 | 1072 | 3750 |  | pre-ready |
| data/horizon/ring.webp | 8385.7 | 9565 | 14163.3 | 1045 | 1045 |  |  |  |
| data/roads/areas.bin.gz | 2073.1 | 2120.1 | 5206.5 | 767 | 767 | 2112 |  | pre-ready |
| data/horizon/buildings.bin.gz | 8385.8 | 9578.1 | 12874.7 | 748 | 748 | 1047 |  |  |
| data/imagery/overview.webp | 2376.5 | 2428.5 | 5309.8 | 739 | 739 |  |  | pre-ready |
| data/signs/atlas.webp | 8964.3 | 13756.5 | 16912.2 | 689 | 689 |  |  |  |
| data/imagery/low-atlas/1.webp | 9981.7 | 10542.9 | 13205.8 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 9981.7 | 10029.3 | 12724.6 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 9981.7 | 10601.7 | 13217.7 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 14275.9 | 25706.2 | 27086.2 | 509 | 508 |  |  |  |
| data/materials/trees-foliage/albedo.webp | 9420.2 | 15116.1 | 17423.8 | 501 | 500 |  |  |  |
| data/buildings/footprints.bin.gz | 2073 | 2119 | 3825.4 | 397 | 397 | 600 |  | pre-ready |
| data/grass/mask.bin.gz | 9531.4 | 16860.9 | 18627.3 | 396 | 395 | 9375 |  |  |
| data/materials/facade-plaster/normal.webp | 12771.9 | 23501.7 | 25086.9 | 363 | 363 |  |  |  |
| data/roads/roads.json | 2074 | 2122.2 | 3658.6 | 359 | 1966 |  | gzip | pre-ready |
| data/people/people.bin.gz | 8275.4 | 8327.7 | 9830.1 | 355 | 355 | 779 |  |  |
| data/horizon/far.bin.gz | 14275.9 | 15096.9 | 16737.4 | 354 | 354 | 451 |  |  |
| data/materials/road-asphalt/normal.webp | 9851.3 | 19221.3 | 20837.8 | 354 | 353 |  |  |  |
| data/materials/road-pavers/normal.webp | 9878.7 | 20575 | 22141 | 347 | 347 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/horizon/far.webp | 14275.9 | 25706.2 | 27086.2 | 509 | 508 |  |  |  |
| data/imagery/high/6_9.webp | 26612.6 | 26660.1 | 26967.3 | 152 | 152 |  |  |  |
| data/materials/ground-asphalt/albedo.webp | 13228.9 | 25400.2 | 26794.6 | 322 | 322 |  |  |  |
| data/imagery/high/6_8.webp | 23016.1 | 25893.3 | 26742.9 | 185 | 185 |  |  |  |
| data/imagery/high/6_6.webp | 22683.7 | 25759.1 | 26691.4 | 199 | 199 |  |  |  |
| data/imagery/high/6_5.webp | 22396.4 | 25737.3 | 26675.7 | 202 | 202 |  |  |  |
| data/imagery/high/6_7.webp | 22928.7 | 25763.9 | 26612.2 | 180 | 180 |  |  |  |
| data/materials/ground-forest/albedo.webp | 13088.6 | 24450.9 | 25846.5 | 320 | 319 |  |  |  |
| data/materials/ground-concrete/albedo.webp | 13182.1 | 25133.7 | 25716.8 | 134 | 134 |  |  |  |
| data/materials/ground-rock/albedo.webp | 13135.2 | 25070.1 | 25713.3 | 151 | 151 |  |  |  |
| data/materials/ground-asphalt/orm.webp | 13229 | 25439.8 | 25692.9 | 54 | 54 |  |  |  |
| data/materials/ground-asphalt/normal.webp | 13229 | 25419.3 | 25660.5 | 52 | 52 |  |  |  |
| data/materials/ground-concrete/normal.webp | 13182.2 | 25174.5 | 25392.9 | 50 | 50 |  |  |  |
| data/materials/ground-concrete/orm.webp | 13182.2 | 25253.7 | 25373.8 | 26 | 25 |  |  |  |
| data/materials/ground-rock/normal.webp | 13135.3 | 25078.5 | 25355.7 | 65 | 65 |  |  |  |
| data/materials/ground-rock/orm.webp | 13135.3 | 25116.9 | 25207 | 21 | 21 |  |  |  |
| data/materials/ground-forest/normal.webp | 13088.6 | 24647.6 | 25127.6 | 111 | 111 |  |  |  |
| data/materials/facade-plaster/normal.webp | 12771.9 | 23501.7 | 25086.9 | 363 | 363 |  |  |  |
| data/materials/ground-forest/orm.webp | 13088.6 | 24778.3 | 25071.5 | 65 | 65 |  |  |  |
| data/materials/ground-grass/albedo.webp | 12948.3 | 23859.3 | 25032.9 | 263 | 263 |  |  |  |

### Requests gating ready (last to finish before ready at 8275 ms)

Network for the ready path ends at 8042 ms; the remaining 233 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 2072.8 | 2117.7 | 8042.2 | 4247 | 4247 | 5082 |  | pre-ready |
| data/imagery/overview.webp | 2376.5 | 2428.5 | 5309.8 | 739 | 739 |  |  | pre-ready |
| data/roads/areas.bin.gz | 2073.1 | 2120.1 | 5206.5 | 767 | 767 | 2112 |  | pre-ready |
| data/materials/roof-tiles/orm.webp | 2415.9 | 4726.5 | 5019.4 | 93 | 92 |  |  | pre-ready |
| data/materials/roof-tiles/normal.webp | 2415.9 | 4433.7 | 4697.8 | 57 | 56 |  |  | pre-ready |
| data/materials/facade-molasse/orm.webp | 2377.2 | 3705.3 | 4694.2 | 215 | 215 |  |  | pre-ready |
| data/materials/facade-molasse/normal.webp | 2377.2 | 3634.5 | 4682.2 | 229 | 229 |  |  | pre-ready |
| data/materials/roof-tiles/albedo.webp | 2415.9 | 4221.3 | 4387 | 35 | 34 |  |  | pre-ready |
| data/materials/road-wood/orm.webp | 2415.8 | 4116.9 | 4174.6 | 13 | 13 |  |  | pre-ready |
| data/materials/road-wood/normal.webp | 2415.8 | 3990.9 | 4070.1 | 18 | 18 |  |  | pre-ready |
| data/materials/road-wood/albedo.webp | 2415.7 | 3872.1 | 3944 | 15 | 15 |  |  | pre-ready |
| data/buildings/footprints.bin.gz | 2073 | 2119 | 3825.4 | 397 | 397 | 600 |  | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 57 (0) | 9.55 | 9.54 | 9.54 | 8281 | 26967 |
| data/materials | 92 (15) | 7.43 | 7.42 | 7.42 | 2289 | 26795 |
| data/buildings | 4 (3) | 4.98 | 4.98 | 6.85 | 332 | 14280 |
| data/horizon | 6 (2) | 2.84 | 2.84 | 3.30 | 332 | 27086 |
| data/imagery/low-atlas | 5 (0) | 1.96 | 1.96 | 1.96 | 9982 | 23819 |
| data/roads | 5 (5) | 1.18 | 2.90 | 4.24 | 332 | 5207 |
| data/terrain | 2 (2) | 1.07 | 1.07 | 3.75 | 49 | 2036 |
| data/signs | 3 (0) | 0.85 | 0.91 | 1.16 | 8275 | 16912 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 2377 | 5310 |
| assets (js/css) | 65 (64) | 0.56 | 1.65 | 1.65 | 47 | 2121 |
| data/grass | 3 (0) | 0.46 | 0.46 | 9.45 | 8358 | 18627 |
| data/water | 7 (6) | 0.42 | 0.42 | 3.61 | 332 | 9770 |
| data/people | 1 (0) | 0.35 | 0.35 | 0.78 | 8275 | 9830 |
| data/trees | 1 (1) | 0.25 | 0.25 | 0.27 | 332 | 1772 |
| data/traffic | 6 (2) | 0.22 | 0.61 | 0.61 | 333 | 9488 |
| data/rail | 2 (1) | 0.08 | 0.11 | 0.29 | 333 | 8641 |
| data/props | 1 (1) | 0.06 | 0.15 | 0.15 | 333 | 1281 |
| data/metro | 2 (1) | 0.06 | 0.17 | 0.17 | 333 | 9733 |
| data/boats | 1 (0) | 0.01 | 0.04 | 0.04 | 8275 | 8383 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 332 | 1028 |
| data/heroes | 1 (1) | 0.00 | 0.01 | 0.01 | 333 | 1081 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 333 | 1070 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 45 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 2103 | 9981 |

### Longest main-thread tasks (> 50 ms)

239 ms @ 2051 · 103 ms @ 8279 · 86 ms @ 8154 · 60 ms @ 14216 · 58 ms @ 8403 · 56 ms @ 8715 · 53 ms @ 3829 · 52 ms @ 8662

## Size audit (files in the build)

| file | on disk | raw | gzip -9 | brotli 11 |
|---|---:|---:|---:|---:|
| data/terrain/height.bin | 3.75 | 3.75 | 2.38 | 1.75 |
| data/roads/roads.json | 1.97 | 1.97 | 0.35 | 0.28 |
| data/roads/areas.bin.gz | 0.77 | 2.11 | 0.84 | 0.54 |
| data/buildings/buildings.bin.gz | 4.25 | 5.08 | 4.25 | 3.80 |
| data/buildings/footprints.bin.gz | 0.40 | 0.60 | 0.40 | 0.33 |
| data/horizon/ring.webp | 1.04 | 1.04 | 1.04 | 1.04 |
| data/horizon/far.webp | 0.51 | 0.51 | 0.51 | 0.51 |
| data/horizon/buildings.bin.gz | 0.75 | 1.05 | 0.75 | 0.60 |
| data/horizon/far.bin.gz | 0.35 | 0.45 | 0.35 | 0.33 |
| data/horizon/ring.bin.gz | 0.18 | 0.24 | 0.18 | 0.17 |
| data/imagery/overview.webp | 0.74 | 0.74 | 0.74 | 0.74 |
| data/props/props.json | 0.15 | 0.15 | 0.06 | 0.05 |
| data/roads/bridges.json | 0.16 | 0.16 | 0.05 | 0.03 |
| imagery/low (120 files) | 1.86 | | | |
| imagery/high (120 files, streamed) | 18.34 | | | |

<!-- OPPORTUNITIES -->
