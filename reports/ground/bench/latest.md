# Load-time benchmark

2026-12-23T02:47:59.870Z · Chromium 161.0.8219.4 · GPU (ANGLE Metal) · cold cache, fresh context per run · median of 1 runs
Build: `/tmp/perf-dist-ground` · served by tools/static-server.mjs (GitHub Pages-like: gzip text only, no-store)

## Headline (median)

| metric | 10mbit |
|---|---:|
| loading screen painted (FCP) | 0.40 s |
| `__game.ready` | 10.80 s |
| **first flyover frame** (goal < 20 s) | **10.94 s** |
| visually complete (requests of first 10 s of flyover done) | 28.45 s |
| last byte before ready → ready (main-thread tail) | 0.29 s |
| transferred before ready | 12.80 MB (178 req) |
| transferred total (to visually complete) | 34.69 MB |
| decoded total (HTTP) / after app gunzip | 39.03 / 58.93 MB |
| long tasks before ready (count / ms) | 4 / 652 ms |
| long tasks in flyover window (count / ms) | 5 / 308 ms |
| flyover frame interval median / p95 / max | 16.6 / 24.1 / 85.7 ms |
| frames > 50 ms in flyover window | 8 |
| render() CPU median / p95 | 0 / 0.1 ms |
| JS heap at ready / after window | 937.5 / 830.6 MB |
| draw calls / triangles at t=0 flyover frame | 1 / 0.00 M |

Per-run values (ready / first frame / visually complete):

- 10mbit: 10.80 s / 10.94 s / 28.45 s

## Waterfall — 10mbit (10 Mbit/s down / 2 up, 40 ms RTT), representative run

`__game.timings` (ms from main.js start; layers load in parallel after the heightfield): heightfield 2061, ready 10494

- layers: buildings 8223, terrain 4443, roads 4359, water 1396, clouds 933, sky 840, hero-stfrancois 786, hero-flon 723, hero-lakeside 705, hero-palud 599, hero-ouchy 384, horizon 378, hero-gare 369, docks 365, props 365, walls 365, landmarks 365, heroes 365, trees 96, boats 35, rail 35, metro 35, traffic 35, people 35, grass 35, signs 35, audio 35
- colliders: buildings 1766, props 1588, roads 369, docks 369, walls 369, heroes 369, rail 369, hero-ouchy 369, hero-gare 369, hero-stfrancois 369, hero-palud 369, hero-flon 369, hero-lakeside 369, trees 360, traffic 35, metro 35

### Top 20 by transferred size

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 2431.5 | 2479.6 | 10510.3 | 4292 | 4291 | 5161 |  | pre-ready |
| data/terrain/height.eb1b0568.gz | 184.6 | 227.5 | 2411.5 | 1085 | 1085 | 3750 |  | pre-ready |
| data/horizon/ring.webp | 10971.9 | 12156.7 | 16763.5 | 1045 | 1045 |  |  |  |
| data/roads/areas.bin.gz | 2431.6 | 2482.2 | 6280.3 | 862 | 862 | 2304 |  | pre-ready |
| data/horizon/buildings.bin.gz | 10972 | 12194 | 15535.9 | 748 | 748 | 1047 |  |  |
| data/imagery/overview.webp | 2999.6 | 3459 | 6811.8 | 739 | 739 |  |  | pre-ready |
| data/signs/atlas.webp | 11465.3 | 16631.5 | 19807.9 | 691 | 690 |  |  |  |
| data/materials/trees-foliage/albedo.webp | 12065.9 | 16932.6 | 19642.3 | 583 | 583 |  |  |  |
| data/imagery/low-atlas/1.webp | 12507.4 | 13038.7 | 15763.9 | 580 | 580 |  |  |  |
| data/imagery/low-atlas/0.webp | 12507.3 | 12622.3 | 15327.2 | 572 | 572 |  |  |  |
| data/imagery/low-atlas/2.webp | 12507.4 | 13095.1 | 15773.5 | 570 | 569 |  |  |  |
| data/horizon/far.webp | 16887.4 | 26963.5 | 28447.9 | 509 | 508 |  |  |  |
| data/buildings/footprints.bin.gz | 2431.6 | 2481.3 | 4152.7 | 397 | 397 | 600 |  | pre-ready |
| data/grass/mask.bin.gz | 12139.7 | 18757.9 | 20521.9 | 388 | 388 | 9375 |  |  |
| data/materials/facade-plaster/normal.webp | 3223.7 | 6647.4 | 8088.7 | 363 | 363 |  |  | pre-ready |
| data/roads/roads.json | 2432.2 | 2484.3 | 3994.3 | 359 | 1966 |  | gzip | pre-ready |
| data/horizon/far.bin.gz | 16887.5 | 16955.5 | 18607.9 | 354 | 354 | 451 |  |  |
| data/materials/road-asphalt/normal.webp | 12439.8 | 21399 | 23027.6 | 354 | 353 |  |  |  |
| data/people/people.bin.gz | 10806.2 | 10851.1 | 12342.7 | 354 | 353 | 777 |  |  |
| data/materials/road-pavers/normal.webp | 12440 | 22659.1 | 24230.9 | 347 | 347 |  |  |  |

### Top 20 by finish time (latest first)

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/horizon/far.webp | 16887.4 | 26963.5 | 28447.9 | 509 | 508 |  |  |  |
| data/imagery/high/6_9.webp | 27996 | 28039.8 | 28349.5 | 152 | 152 |  |  |  |
| data/imagery/high/6_8.webp | 25953.4 | 27456.7 | 28201.9 | 185 | 185 |  |  |  |
| data/materials/ground-asphalt/albedo.webp | 15932.1 | 26683.9 | 28113.1 | 322 | 322 |  |  |  |
| data/imagery/high/6_6.webp | 25205.7 | 27113.6 | 28035.1 | 199 | 199 |  |  |  |
| data/imagery/high/6_7.webp | 25930.4 | 27163.9 | 28011.1 | 180 | 180 |  |  |  |
| data/imagery/high/6_5.webp | 25109.7 | 27051 | 27993.2 | 202 | 202 |  |  |  |
| data/materials/ground-forest/albedo.webp | 15886.4 | 25987.8 | 27409.9 | 320 | 319 |  |  |  |
| data/materials/ground-concrete/albedo.webp | 15913.3 | 26537.4 | 27117.1 | 134 | 134 |  |  |  |
| data/materials/ground-asphalt/orm.webp | 15932.1 | 26821.5 | 27066.7 | 54 | 54 |  |  |  |
| data/materials/ground-asphalt/normal.webp | 15932.1 | 26776 | 27004.3 | 52 | 52 |  |  |  |
| data/materials/ground-rock/albedo.webp | 15886.6 | 26257.8 | 26916.8 | 151 | 151 |  |  |  |
| data/materials/ground-concrete/normal.webp | 15913.3 | 26562.6 | 26775.1 | 50 | 50 |  |  |  |
| data/materials/ground-concrete/orm.webp | 15913.4 | 26614.3 | 26729.5 | 26 | 25 |  |  |  |
| data/materials/ground-grass/albedo.webp | 15886.1 | 25521 | 26637.1 | 263 | 263 |  |  |  |
| data/materials/ground-rock/normal.webp | 15886.6 | 26284.3 | 26567.4 | 65 | 65 |  |  |  |
| data/materials/ground-rock/orm.webp | 15886.6 | 26418.6 | 26515.9 | 21 | 21 |  |  |  |
| data/materials/ground-forest/normal.webp | 15886.4 | 25999.8 | 26491.9 | 111 | 111 |  |  |  |
| data/materials/ground-forest/orm.webp | 15886.5 | 26079.1 | 26371.9 | 65 | 65 |  |  |  |
| data/materials/ground-soil/normal.webp | 15886.3 | 25969.9 | 26237.5 | 63 | 62 |  |  |  |

### Requests gating ready (last to finish before ready at 10802 ms)

Network for the ready path ends at 10510 ms; the remaining 291 ms is main-thread work (parse, decode, geometry, GPU upload).

| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |
|---|---:|---:|---:|---:|---:|---:|---|---|
| data/buildings/buildings.bin.gz | 2431.5 | 2479.6 | 10510.3 | 4292 | 4291 | 5161 |  | pre-ready |
| data/materials/ground-gravel/albedo.webp | 3482.2 | 7638.6 | 8149.9 | 164 | 164 |  |  | pre-ready |
| data/materials/facade-plaster/normal.webp | 3223.7 | 6647.4 | 8088.7 | 363 | 363 |  |  | pre-ready |
| data/materials/ground-gravel/normal.webp | 3482.2 | 7678.2 | 8023.9 | 89 | 89 |  |  | pre-ready |
| data/materials/ground-gravel/orm.webp | 3482.2 | 7713.1 | 7887.1 | 39 | 38 |  |  | pre-ready |
| data/materials/road-granite/albedo.webp | 3384.2 | 7457.5 | 7855.9 | 93 | 92 |  |  | pre-ready |
| data/materials/road-granite/orm.webp | 3384.3 | 7543.9 | 7666.3 | 30 | 30 |  |  | pre-ready |
| data/materials/hero-lakeside-rubble/normal.webp | 3297.4 | 7214.7 | 7632.3 | 103 | 103 |  |  | pre-ready |
| data/materials/road-granite/normal.webp | 3384.2 | 7511.4 | 7591.9 | 18 | 18 |  |  | pre-ready |
| data/materials/hero-lakeside-marble/orm.webp | 3312.6 | 7440.7 | 7497.1 | 15 | 14 |  |  | pre-ready |
| data/materials/hero-lakeside-marble/normal.webp | 3312.6 | 7425.1 | 7465.9 | 12 | 12 |  |  | pre-ready |
| data/materials/hero-lakeside-rubble/albedo.webp | 3297.4 | 7188.7 | 7410.7 | 53 | 52 |  |  | pre-ready |

### By group

| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |
|---|---:|---:|---:|---:|---:|---:|
| data/imagery/high | 57 (0) | 9.56 | 9.55 | 9.55 | 10813 | 28350 |
| data/materials | 112 (51) | 8.17 | 8.14 | 8.14 | 2797 | 28113 |
| data/buildings | 5 (3) | 5.05 | 5.05 | 6.80 | 323 | 16782 |
| data/horizon | 6 (2) | 2.84 | 2.84 | 3.30 | 323 | 28448 |
| data/imagery/low-atlas | 5 (0) | 1.96 | 1.96 | 1.96 | 12507 | 25935 |
| data/roads | 6 (6) | 1.51 | 3.23 | 5.11 | 323 | 6280 |
| data/terrain | 3 (2) | 1.09 | 1.09 | 3.76 | 49 | 16008 |
| data/signs | 3 (0) | 0.84 | 0.91 | 1.12 | 10806 | 19808 |
| assets (js/css) | 90 (88) | 0.76 | 2.14 | 2.14 | 48 | 15956 |
| data/imagery/overview.webp | 1 (1) | 0.74 | 0.74 | 0.74 | 3000 | 6812 |
| data/grass | 4 (0) | 0.44 | 0.44 | 9.43 | 10942 | 20522 |
| data/water | 7 (6) | 0.42 | 0.42 | 3.61 | 323 | 12284 |
| data/people | 1 (0) | 0.35 | 0.35 | 0.78 | 10806 | 12343 |
| data/trees | 1 (1) | 0.24 | 0.24 | 0.26 | 323 | 2173 |
| data/traffic | 6 (2) | 0.19 | 0.52 | 0.52 | 323 | 12020 |
| data/props | 2 (1) | 0.12 | 0.28 | 0.28 | 323 | 12106 |
| data/hero-ouchy | 1 (1) | 0.11 | 0.42 | 0.42 | 323 | 2059 |
| data/rail | 2 (1) | 0.08 | 0.11 | 0.29 | 323 | 11164 |
| data/metro | 2 (1) | 0.06 | 0.17 | 0.17 | 323 | 12314 |
| data/walls | 1 (1) | 0.05 | 0.05 | 0.18 | 323 | 1574 |
| data/hero-stfrancois | 1 (1) | 0.04 | 0.18 | 0.18 | 323 | 1837 |
| data/hero-flon | 2 (2) | 0.03 | 0.03 | 0.03 | 323 | 1989 |
| data/boats | 1 (0) | 0.01 | 0.04 | 0.04 | 10806 | 10914 |
| data/hero-gare | 1 (1) | 0.01 | 0.05 | 0.05 | 323 | 1710 |
| data/hero-palud | 1 (1) | 0.01 | 0.03 | 0.03 | 323 | 1785 |
| data/heroes | 1 (1) | 0.01 | 0.02 | 0.02 | 323 | 1445 |
| data/docks | 1 (1) | 0.00 | 0.01 | 0.01 | 323 | 1322 |
| data/landmarks | 1 (1) | 0.00 | 0.01 | 0.01 | 323 | 1376 |
| index.html | 1 (1) | 0.00 | 0.00 | 0.00 | 0 | 46 |
| data/imagery/manifest.json | 2 (1) | 0.00 | 0.00 | 0.00 | 2467 | 12507 |
| data/hero-lakeside | 1 (1) | 0.00 | 0.00 | 0.00 | 323 | 1885 |

### Longest main-thread tasks (> 50 ms)

398 ms @ 2418 · 155 ms @ 10812 · 106 ms @ 10659 · 88 ms @ 10568 · 72 ms @ 11054 · 67 ms @ 16820 · 60 ms @ 2816 · 59 ms @ 10983 · 56 ms @ 11237 · 54 ms @ 11183 · 50 ms @ 28502

## Size audit (files in the build)

| file | on disk | raw | gzip -9 | brotli 11 |
|---|---:|---:|---:|---:|
| data/terrain/height.bin | 3.75 | 3.75 | 2.37 | 1.75 |
| data/roads/roads.json | 1.97 | 1.97 | 0.35 | 0.28 |
| data/roads/areas.bin.gz | 0.86 | 2.30 | 0.95 | 0.60 |
| data/buildings/buildings.bin.gz | 4.29 | 5.16 | 4.29 | 3.84 |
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
