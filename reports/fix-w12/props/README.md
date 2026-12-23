# Round 5 (w12) props fixes

Build: `/tmp/fix5-props` on port 4317 (the before build is `/tmp/fix5-props-before`). Views: `views.json` (inspectors' coordinates) and `views-extra.json` (nearby views). Shots: `before/<name>.png` and `after/<name>.png`.
Pipeline re-run: `.venv/bin/python pipeline/props/build.py` → `public/data/props/props.json`.

## Systemic causes fixed

1. **Benches on slopes** (`pipeline/props/build.py` `bench_ok`, `src/world/props/index.js`, `geometry.js`):
   - Before, the slope check ran only along the bench (end to end, ≤ 0.2 m), and at runtime the bench sat on its lowest foot. That buried the uphill legs, and seated people (anchored at the ground under the seat) hovered.
   - Now the pipeline measures the ground range over the whole bench plus the place for your feet (2.0 × 1.35 m) and drops any spot above 0.3 m. That drops 66 benches (700 → 634); `stats.benchesSteep` counts the slope and trunk rejects together.
   - At runtime the bench stands at its centre with a level seat, and its legs continue 0.35 m below the frame, so the downhill feet always reach the ground.
2. **Bus shelters in berms:**
   - A shelter's floor plus 0.3 m around it must have ≤ 0.35 m of relief. Otherwise it slides along the kerb by up to ±3 m, and if that fails it is dropped (`shelter_level` in `unposted`). Shelters go from 94 to 70, of which 18 had no level spot.
   - Shelter posts now run 0.4 m below the floor.
3. **Signal and sign poles in facades:** `roadside()` (vehicle signals, crossing signs, road signs) and the pedestrian heads now keep `FACADE_GAP` = 0.6 m from every footprint and OSM building outline. Signals go from 218 to 210.
4. **Pedestrian heads:** the crossed road now comes from the OSM `footway=crossing` way through the crossing node, not from the nearest centreline (near junctions that was often the side street). This re-oriented 19 crossings.
5. **Duplicate totems:** only one totem per stop name within 15 m (stops 153 → 141). A generated shelter now stands 4.6 m from its totem, up from 3.5 m.
6. **Café terraces:** a table and its chairs need ≤ 0.45 m of relief over 2 × 2 m (tables 195 → 167, planters 130 → 113).

## Findings

| id | result | before / after | note |
|---|---|---|---|
| slopes-w12-13 | **fixed** (shelter removed) | `before/slopes-w12-13.png` / `after/slopes-w12-13.png`, `before|after/mo-near-1.png` | The Musée Olympique shelter has no level spot within ±3 m (the berm is terrain), so it is dropped; the stop totem stays. The berm itself is still there: see "for terrain". I didn't touch the TL totem lean (the models are world-vertical; the lean is lens perspective) or the glass. |
| slopes-w12-12 | **fixed** | `before/slopes-w12-12.png` / `after/slopes-w12-12.png`, `after/croix-near.png` | The pole was 0.3 m from the facade; every kerbside spot within 3.5 m of the kerb was too close, so the signal is dropped (the other approaches keep theirs). |
| slopes-w12-24 | **not reproduced** | `before/slopes-w12-24.png` / `after/slopes-w12-24.png` | The two ped heads at (126.4, 269.5) and (120.3, 277.0) face 219° and 39°, across the zebra. The road runs 309°/129°, and the vehicle heads on the same poles face the traffic. From the inspector's spot you see the ped heads three-quarter on. The missing stop bar belongs to roads. |
| oldtown-w12-20 | **fixed** (systemic) | `before/oldtown-w12-20.png` / `after/oldtown-w12-20.png`, `before|after/cathedrale-near.png` | Legs reach the ground and seats stay level; 66 benches on banks are gone. |
| flon-w12-18 | **fixed** (totems); bus lane and bicycles not fixed | `before/flon-w12-18.png` / `after/flon-w12-18.png`, `before|after/flon-near.png` | The duplicate Lausanne-Flon totem on the road edge is gone, and the remaining one stands 4.6 m from the shelter centre. I didn't work on the Bel-Air totem in the yellow bus bay: bus bays aren't in roads.json, so the pipeline can't see them. The bicycles on grass are docks, not props racks (racks already reject grass). |
| oldtown-w12-17 | **not fixed** (data-faithful) | `before/oldtown-w12-17.png` / `after/oldtown-w12-17.png` | The 5 benches are real OSM nodes (12110977551–5), and Hoa Sen (node 3395984780) is tagged `outdoor_seating=yes`. Ground relief there is only 0.22 m. The bare look comes from the asphalt surface (roads) and the windowless wall (buildings). |
| stfrancois-w12-24 | **fixed** (data-verified) | `before/poste-lantern.png` / `after/poste-lantern.png` (the lantern is not in frame at street level) | The terrace is a hero deck the DTM doesn't know. The lantern at (−94.7, −577.5) is dropped through `LANTERN_SKIP` (12 m), and none are left within 45 m of the spot. |
| robot `outline/1265082474/obelisk` (165.9, −795.9) | **not props** | `before|after/robot-obelisk.png` | This collider is registered by `src/world/roads/colliders.js` (a bridge outline): for roads. |
| robot `metro:m1` (−846, −859.9) | **not props** | `before|after/robot-m1.png` | Registered by `src/world/metro/colliders.js`: for metro. |

The nearby views show nothing that got worse.

## Tests

- `node --test test/props.test.js`: 10/10 pass. Two tests are new:
  - every bench foot and shelter post reaches the ground with the runtime heightfield;
  - one totem per stop name within 15 m.
- `npm test`: 334/335. The failure is `traffic-wires.test.js` "11 poles on a footway". It comes from the traffic fixer's in-progress `wires.json` / `build_wires.py`, not from props.

## Budget

Draw calls are unchanged. Each bench gets 4 short 6-sided leg bars in both LODs (about 60 triangles per bench); shelter posts are only taller. Instance counts go down: benches −66, shelters −24, tables −28, planters −17, stops −12, signals −8.
No per-frame allocations.

## For other owners

- **people (important):** re-run `pipeline/people/build.py`. It reads benches and tables from props.json, and its seat anchors still point at the 66 dropped benches and 28 dropped tables, so seated people would sit on nothing there. Benches now stand at their centre height, which matches the anchor's `ground - 0.09`.
- **traffic:** `pipeline/traffic/build_wires.py` POLES are read by props. After a wires change, re-run `pipeline/props/build.py`.
- **terrain:** the Avenue Fantaisie berm next to the pavement at (95, 485) cuts the sidewalk edge.
- **roads:** the obelisk outline wall on footway 1086374543 (robot); the missing stop bar at Montchoisi (124.9, 274.5).
- **metro:** the `metro:m1` wall across footway 584711583 at (−846, −860) (robot).
- **All:** re-run `pipeline/props/build.py` after any terrain re-bake. The new bench/shelter test will flag spots that move.
