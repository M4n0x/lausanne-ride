# Round 6: bridges (area `bridges`, port 4319, build `/tmp/fix6-bridges`)

The user said: "bridges are weird, for example pont bessière is not accurate now, fix him and take this learning to other bridges".

The Pont Charles-Bessières is rebuilt from sources and photos. The audit of the other bridges is only partly done (see the table below).

**Shots:**
- Before: `reports/bridges-w13/before/`.
- After, same poses: `after/`. New poses are in `views-new*.json` and `views-qa.json`.
- Sheets:
  - `compare-side.png` and `compare-deck-ends.png`: before (left) and after (right).
  - `after-new-views.png`: the Rue Saint-Martin, worm's-eye, photo-1, deck and aerial poses.

## Sources (verified)

- Lausanne: `lausanne.ch` "Pont Bessières" page (Lausanne 1900 heritage pages).
- fr.wikipedia "Pont Charles-Bessières" and de.wikipedia "Pont Bessières".
- Commons category "Pont Bessières" / "Pont Saint-Martin (Lausanne)", and the two local photos in `data-raw/roads-real/photos/` (not committed).
- Structurae returned 403, so I used search snippets only.

**Facts used:**
- Built 1908–1910, 120 m long.
- A two-hinged steel arch: 80 m between the hinges and 81.2 m between the abutment faces, in 20 panels of 4 m.
- Five riveted plate-girder ribs, 3 m apart.
- Deck 15 m wide (9 m roadway and two 3 m pavements).
- Abutment piers 4 m thick, with one 15 m masonry vault beyond each.
- Four Louis XVI obelisks, about 11 m tall, one pair on each abutment.
- Deck 23 m above the Rue Saint-Martin.
- Parapet: about 1.10 m in 1910, 1.30 m in 1972, and since 2003 about 1.55 m inclined anti-climb screens (grey sheet panels).
- **The 2017 reinforcement was on the Pont Chauderon, not Bessières.** The brief had this wrong.
- **Pont Saint-Martin (m2, 2007):**
  - It runs directly under the Bessières axis; OSM agrees: subway ways 32643740 and 313989606 sit at u = −2 and +1.5 m.
  - It passes through portals cut in the feet of both abutments.
  - It is a concrete box girder about 86–87.5 m long, on Y-shaped forked piers. Structurae gives a 32 m main span.
  - The arch springs just above the portals.
- **The arch does not spring at the valley floor.**
  - Both photos and the Commons views put the springing just above the m2 portal: about 505.5 m in game, with a rise of about 8 m (span/10).
  - The brief's "springs at 492–494 m" would put the ribs through the m2 trains.

## Pont Bessières: items

| # | Item | State | Before → after | Notes |
|---|---|---|---|---|
| 0 | Deck height (root cause) | **fixed** | `bess-deck-*`, `bess-end-*` | The OSM bridge ways end on the DTM valley cliffs, so the deck sat at 510.1 → 509.4 m. The raw swissALTI3D (`data-raw/terrain/height.orig.bin`) has the street at 515.3 m (east) and 514.8 m (west). It is now pinned there: `build_roads.py` `bridge_heights()` `DECK_ENDS`. The rider is 21–22 m over the Rue Saint-Martin. |
| 1 | Extent: piers, side vaults, obelisks | **fixed** | `bess-end-w/e`, `bess-deck-west` | Outline 1265082474 covers s −4…118 m; the OSM ways cover only the steel span. New `extChain()` draws beyond the ways: two 4 m masonry piers outside the 81.2 m span, a 15 m vault plus a 3 m end wall each side (faces from the ground to the road, voussoir ring and dark recess where the ground falls away), and obelisks on the piers. |
| 2 | Arch | **fixed** | `compare-side.png`, `bess-stmartin-*` | Five ribs (box 0.5 × 1.3 m, outer ones with angle-iron highlights) on a two-hinged segmental curve: hinges on the impost, springing 505.5 m, crown 513.6 m. Latticed posts every 4 m with lacing, X diagonals in the outer planes where the spandrel is tall. Floor beams every panel, K-lattice bracing between the ribs, stringers. Paint is a lighter olive (`reseda` 0x6b7a55). |
| 3 | Parapets | **fixed** | `bess-deck-*` | Light-grey sheet panels on flat posts every ~3 m, leaning out and curling outward at the top, with a tube rail at 1.6 m. A beige stone cornice with modillions sits under the deck edge (photo 1). |
| 4 | m2 deck | **fixed** | `bess-side-a25/b40`, `bess-worm` | Chamfered box-girder section instead of the plain box (`metro/structures.js` `m2Track`), and two Y-shaped forked piers at 0.317 and 0.683 of the run (spans ~27.75 + 32 + 27.75 m). The pier column is a collider; the arms start ~2.3 m over the street. Each abutment has a portal opening with a concrete reveal at the m2 track, a dark back wall, and the metro portal headwall behind. |
| 5 | Ends: terrain wedges and dark undersides | **improved** | `compare-deck-ends.png` | The pier and vault masonry now covers the cliff wedges. The approach ramps (`fix_ends`) are still 14–20 m long, because the corridor conditioning keeps the streets ~2 m under the real deck. That is a ground fix; see "for ground". |
| 6 | Rue Saint-Martin underneath | **kept** | `bess-stmartin-*` | The street is free under the arch: m2 deck underside ~498.4 m, street ~493.5 m. A new test checks it, and that the deck collider is at the drawn deck. |
| — | Traffic and trolleybus wires | **regenerated** | | `network.json` and `wires.json` bake roads.json deck heights; cars floated 3 m under the new deck until regenerated. `parked.json` (also rewritten by `build_traffic.py`, without its validator) was restored to HEAD. |

## Visual QA round 5 (w13)

| Id | State | After | Notes |
|---|---|---|---|
| stfrancois-w13-01 (Rue Caroline × Bessières east end) | **improved** | `after/p035-rue-caroline-chase.png` | The cars are no longer buried; the deck and traffic heights are consistent. Now visible: the 20 m end ramp from the 515.3 m deck down to the conditioned street (~513 m) shows as a grey lobe over the zebra. It goes away once ground keeps the street at its raw level (see "for ground"). |
| stfrancois-w13-04 (footpath, cliffs, kiosk, Escaliers des Grandes-Roches) | **not fixed** | `after/v-stfrancois-w12-02.png` | The stair-stepped stone cliffs are the walls layer, the floating glass box is the m2 lift kiosk (metro entrances), and the floating flight is the steps / terrain. None of these are in my files. |
| flon-w13-01 (Grand-Pont north deck step) | **not fixed** | `after/x-w13-grand-pont-north.png` | Unchanged. The trolleybus clipping comes from the step between Rue du Grand-Pont and the deck at the north end; not investigated for lack of time. |

## Robot (`node tools/robot.mjs --quick`)

- **w12-final:** 91 actionable, 14 owned by bridges (wall-on-way 10, ledge 3, water 1).
- **Roads fixer's robot-2:** 69 actionable, 14 bridges.
- **`robot-1` (this round, after):** 57 actionable, **11 bridges** (wall-on-way 7, ledge 3, water 1, fall-through 0).
- **Fixed (systemic):** railing-less `way/` decks now get a collider width of at least 3.5 m (`colliders.js` `WAY_DECK_MIN`). The robot no longer drops off 2 m footbridge decks onto the slope under them and then into the piers. This cleared both Sévelin pier clusters (Marc-Dufour, 1266301414 and 1087530964) and the fall-through at (21.3, −1015.3).
- **Left in place:** the roads fixer's `addJoints` bend discs in `colliders.js`.
- **Still open:**
  - `chain/375289921` railing across the Ruelle du Flon (×2), and `chain/864114865` railing across 871158718. These are 'low' footbridges with a ground way crossing 1–2 m under the deck, which is impossible, so the heights or the crossing are wrong. A gap or pin in `bridge_fix` is the likely fix; not done.
  - `metro:m1` railing at (−854, −856).
  - Grand-Pont, Chauderon and Trabandan piers (riders on the ground under the deck).
  - Ledges at (−254, −768) and (−240.6, 581.3) on step decks, and (−930, −1226).
  - Water on 24838233 (lateral 1.98: the 3.5 m floor may not reach; the chain's own railing should).

## Other bridges: audit (partly done)

The checklist is now at the top of `src/world/roads/bridges.js`. What I checked against sources:
- **Grand-Pont:**
  - The parapet is metal (the 2005 "Catalpa" railing; originally cast iron on stone plinths), and the model has a metal railing. OK.
  - The deck was rebuilt in 2022 as a continuous prestressed slab, as modelled.
  - There are 19 upper arches (and 6 lower ones, now buried). OK.
  - The north-end step (flon-w13-01) is open.
- **Pont Chauderon:** Melan reinforced-concrete arches, 6 × 28.75 m, twin parallel bridges and two pairs of stone pylons, matching the model. The parapet type is unsourced.
- **Pont Marc-Dufour:** heritage-listed bridge over the CFF; its low wall and guardrail are protected. The model's generic 'beam' with stone parapet is probably right as a low wall; type unverified.
- **Avenue Juste-Olivier, footbridges, small generic bridges:** not audited this round.
  - Known systemic issue: generic `beam` bridges get `parapet: 'stone'` (solid walls) by default, while most real small Lausanne bridges have steel railings.
  - The rule is in the checklist; applying it needs per-bridge photos.

## Tests

- `npm test`: all pass except two that are not mine. Neither touches my files or data.
  - `test/roads.test.js` "through-tunnels…: Barre ribbons drawn": tunnel 23405137's ys are identical to HEAD. It depends on render.json, build.js and terrain from the roads and tunnels fixers. The roads fixer already flagged it.
  - `test/traffic-placement.test.js` "shipped parked cars pass every rule": kerb violations at (−562, 642), far from any bridge. `parked.json` is HEAD; the surrounding kerbs or terrain moved under it.
- `node --test test/roads.test.js test/metro.test.js`: all bridge and metro tests pass, including a **new test**, "Pont Bessières: deck at street level, arch springing over the m2 portals, piers and vaults beyond the span".

## Budget

**Roads triangle total: 678,357** (limit 680,000; it passes).
- The Pont Bessières model went from 3,890 to 8,270 triangles (+4.4k).
- Of the 12.4k first version, I trimmed 4.1k: inner ribs at 4 m sampling, single-box inner posts, lacing every 0.9 m on the outer ribs only, coarser stringers and vault walls, 4-faced modillions every 1.4 m, posts every 3 m, no kerb plinths.

**Metro:** two forked piers (2 × 9 boxes) and a 2-point-richer deck profile, a few hundred triangles.

**Draw calls:** none added; everything goes into the existing merged groups (ashlar, concrete, steel, structure; metro opaque).

**Per frame:** no new allocations.

## Pipelines run

- `build_roads.py --bridges-only`, twice.
- The terrain bake under the lock (`condition_corridors.py`, `build_quays.py`, `landmarks/build.py`), twice. The lock was taken and released by me.
- `pipeline/traffic/build_traffic.py` and `build_wires.py`, with `parked.json` restored to HEAD after each run.

**Side effects in `roads.json`:**
- Grand-Pont footways 1307019505, 44613019 and 1288554698 end nodes moved +0.09 m. This comes from the outline-rim snapping (a node 0.3 m inside the outline edge was left 5 m under the Bessières deck).
- Footbridge 46829069 mid node +2.8 m, which follows the current terrain (clamp), and is unrelated to my code.

## For ground (please forward)

**1. Bessières approaches.** `condition_corridors.py` keeps the street ~2.2 m under the real deck at both Bessières ends:
- Way 5119053, east end node 35295146: deck 515.3, street ~513.1, raw DTM 515.3.
- Way 5119054 / 1576963663, west end node 35295147: deck 514.8, street ~513.2, raw DTM ~514.7.

The cause:
- The way's profile is median- and grade-smoothed through the DTM cliff at the abutment (the OSM end node sits on it), so `dref` at the node is ~512.7 m.
- The deck-flush rule (`abs(bridge_node_y − dref) < 2.5`, line ~623) therefore misses by 0.1–0.3 m.

Suggested fix: for these nodes, anchor the street to the deck, by trusting the deck when the end is pinned (`DECK_ENDS` in `build_roads.py`) or by raising the tolerance to ~3 m; or exclude profile samples within ~6 m of a bridge end. After the re-bake, rerun `build_roads.py --bridges-only` (the `fix_ends` ramps then shrink to nothing) and the traffic network.

**2. stfrancois-w13-04.** The terrain near the east abutment, south side (stair-stepped cliffs, cobble wave), and the floating upper flight of the Escaliers des Grandes-Roches.

## For metro

**stfrancois-w13-04.** The Bessières lift kiosk (glass box) floats over the footpath near (224, −725). Its entrance height should follow the conditioned ground.

## For roads

- **flon-w13-01:** the Grand-Pont north-end deck step under the trolleybuses. Bridges can pick this up next round if you prefer.
- **The two 'low' footbridges** whose railings cross ground ways: chain/375289921 × Ruelle du Flon 298634583, and chain/864114865 × 871158718. The crossing heights are impossible: deck 1–2 m over a way that passes under it.
