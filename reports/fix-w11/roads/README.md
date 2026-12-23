# Roads: QA w11 fix round (round 4)

Before shots: `before/<id>.png`. After shots: `after/<id>.png`. Both sets come from the same views (`views.json`: the inspectors' own views where they exist, otherwise a teleport to the reported x/z). The before set is from the build at the start of this round; the after set is from the final build.

## Status per finding

### Highs (12 from by-owner.json, plus the coordinator's additions)

| id | status | note |
|---|---|---|
| flon-w11-01 | **fixed** | The Passerelle du Grand-Pont west part (23406978) is now elevated at 496 m end to end (`ELEVATED` in build_roads.py), so the rider lands on the deck instead of in the 490 m DTM dip. |
| ouchy-w11-09 | **fixed** | ZONE 30 is only placed where it does not overlap another stencil. It no longer sits upside down over the bike symbol on Av. de la Harpe (markings.py; zone30 count 75 → 73). |
| stfrancois-w11-03 | **fixed** | Green band on Place Saint-François is gone. Foot ways that lie mostly inside *any* paved area are no longer cut out of the other areas (two-pass `build_areas`). Extra shot: `stfrancois-w11-03-top.png`. |
| oldtown-w11-12 | **fixed** | Rumine perron: roads no longer draws steps 342267473 or footway 1587109082. The heroes model draws them (`HERO_SURFACES` in build.js). The dark stripes across the treads are gone. |
| slopes-w11-01 | **fixed** (deck) | The Avenue Juste-Olivier deck (25748535) now runs 455.0 → 450.0 instead of 452.1 → 449.75. Mid clearance over the ground is 7.5 m (max 8.2 m). It meets the coordinator's targets: 454.3 / 453.0 / 451.7 at the three points. `fix_ends` ramps the south approach back to the street, which really is at 453–455 m 6–24 m behind the DTM's cutting rim at the end node. Footbridge 1356399201 is raised by about 1.1 m (450.2 → 454.6). Shots: `slopes-w11-01.png`, `slopes-w11-01-under.png`. Footbridge 32270967 (x 1086, z −48) is **not changed**, see the rail notes below. |
| flon-w11-14 (roads parts) | **improved** | Grand-Pont: the dark rubble texture is replaced by a new pale grey-beige dressed-ashlar set, `road-dressed` (Poly Haven *Sandstone Blocks 08*, CC0, desaturated to 45 %). The arches get a ring of radial voussoirs 0.75 m deep with alternating tints and a key stone. Chauderon lift walkways: footbridges whose ways are all `surface=metal` now draw as dark steel with two slim columns per pier instead of a pale concrete slab and wall pier. A small pale landing underside remains next to the lift towers. Shots: `flon-w11-14-sec-x23-grand-pont-piers-under.png`, `flon-w11-14-flon-w10-14-x16-pont-chauderon-clean.png`. The `road-ashlar` set is left untouched because hero-ouchy uses it for rubble. |
| slopes-w11-09 | **improved** | Stair side skirts now close the gap between the treads and the ground (about 5k tris). The flight is still somewhat crooked. |
| slopes-w11-15 | **not fixed** | A dedupe now skips a zebra way whose midpoint is within 3 m of an earlier one, but the fused bars on the right of the crossing are still visible in the after shot. |
| slopes-w11-12 | not fixed | A pale prong from sidewalk ribbon 1358985703 still runs into the road. |
| stfrancois-w11-08 | not fixed | Sawtooth around service road 212462877 and the steps is still there. Raising BIAS_PER_LEVEL from 0.32 to 0.6 helps the layer order elsewhere, but not here. |
| oldtown-w11-15 | not fixed | |
| flon-w11-12 | not mine | The notch is terrain: the ground dips 0.7 m in the last 6 m before the Grand-Pont east deck end, around (−176…−178, −667…−670). The floating beam is the buildings' façade band; there is no road deck there. |
| oldtown-w11-13 | not fixed, needs terrain | The stray Bessières approach (node 8542795582) was already dropped in round 3. The hump is in the DTM and needs a terrain re-bake. |
| oldtown-w11-07 | not mine | The Riponne slab belongs to buildings. |
| ouchy-w11-03 | not mine | Area footway outline 344986251; roads does not draw it. |
| flon-w11-08 | not mine | The Charmettes ridge is terrain or walls. |
| stfrancois-w11-06 | not mine | Buildings' façade band; no road deck there. |
| slopes-w11-08 | not mine | The pedestrian area outline (48396709) sits on a garage roof. It needs a parapet from buildings. QA teleports land on area outlines. |

### Mediums and lows

| id | status | note |
|---|---|---|
| flon-w11-16 | **not fixed** | The torn crosswalk bars at Place de l'Europe reproduce with *only* the roads layer loaded, so the cause is inside roads. It is not BIAS_PER_LEVEL (tested 0.32), not the zebra dedupe, not PAINT_UP (tested 0.02), and not the bar column density (tested 0.5 m adaptive columns). With 3 m ribbon columns the tears move but do not go away. It looks like a second surface over the paint at the junction. Still open. |
| flon-w11-15 | improved | Surface car parks (`amenity=parking`, 219 areas) are now drawn as asphalt areas. The row nearest the camera is still outside the OSM polygon, possibly a traffic-side placement issue. |
| gare-w11-16, stfrancois-w11-12, stfrancois-w11-21, ouchy-w11-22, ouchy-w11-25, flon-w11-21, flon-w11-28, flon-w11-26, ouchy-w11-15, ouchy-w11-16 | not fixed | Not attempted in the time budget. BIAS_PER_LEVEL 0.6 may help some overlap cases. Shots are in `after/`. |
| gare-w11-17 | not mine | Terrain: stair 1364446396 has 17 steps but only 0.36 m of DTM rise. |
| gare-w11-25, stfrancois-w11-26, oldtown-w11-29 | not fixed | Lows, not attempted. |
| ouchy-w11-08 (traffic) | not mine / not reproduced | No motor way within 14 m of the plaza (area 24734402). Quai d'Ouchy 37538271 is 22 m away. |
| slopes-w11-11 (traffic) | not done | No kerb gaps at side-street mouths yet. |

## Other changes this round
- Grand-Pont piers: `slidePiers` now uses dynamic programming over the interior pier positions. Every opening stays within 6.6–7.7 m, the layout blocks as little ground way as possible, and piers move as little as possible. The old greedy slide lost a pier when the chain ends moved by 2 m after the re-bake. That loss made the opening 16.4 m and failed the test. It now gives 16 piers with openings of 6.7–7.7 m.
- `under` ways in bridge_fix.py: pieces running nearly parallel to the deck axis (|cos| > 0.8) no longer count.
- Ribbons: `SIMPLIFY_TOL` changed from 0.03 to 0.04 and wide-way columns from every 3 m to every 4 m, to pay for the parking areas and stair skirts.
- `BIAS_PER_LEVEL` changed from 0.32 to 0.6 (index.js).
- `pipeline/roads/materials.py` now takes optional set names and a per-set saturation.

## Tests
- `node --test test/roads*.test.js`: 4/4 pass.
- `CI=true npm test`: 329/330. The one failure is not roads: "data: enough trees, compact, on the ground, out of the lake", with a tree in the lake at (601.4, 1030.4). That is trees or terrain data; trees.bin.gz was re-baked at 08:18.

## Budget
- Road triangles: 670,781, under the test limit of 680,000. Before the cuts it was 712,909.
  - +32k for parking areas, +5k for stair skirts, +~2k for voussoirs.
  - Paid for by SIMPLIFY_TOL 0.04 and 4 m ribbon columns.
- Draw calls: unchanged.
- Textures: `road-dressed` takes `road-ashlar`'s slot in the roads texture array, so the layer count is unchanged. The new files add 45 kB.
- No new per-frame allocations.

## Notes for other owners
- **rail**: the Juste-Olivier deck (25748535) and footbridge 1356399201 have moved up. Re-run `pipeline/rail/build.py` so the wires adjust. Footbridge chain/32270967 (x 1086, z −48) sits on the DTM at 459–465 m. I need the rail height there to know how high it must go; send it and I'll pin the footbridge in `ELEVATED`.
- **traffic**: the decks changed, so re-run network.json/parked.json for:
  - the Juste-Olivier deck, now 455.0 → 450.0 m, with new approach ramps;
  - the Passerelle du Grand-Pont, now at 496 m.
- **terrain**:
  - oldtown-w11-13: the hump needs a re-bake.
  - flon-w11-12: 0.7 m dip before the Grand-Pont east end at (−177, −668).
  - gare-w11-17: the stair has no DTM rise.
  - Grand-Pont: the chain's west station moved 2 m with the latest bake.
- **buildings**:
  - slopes-w11-08: parapet on the garage roof under area 48396709.
  - stfrancois-w11-06 and flon-w11-12: the "beam" is a façade band.
  - oldtown-w11-07: the Riponne slab.
- **hero-flon**: the Chauderon lift walkways (83629360, 700077601–602) are now dark steel. A pale landing underside remains where 83629360 meets the towers. If your towers model that landing, tell me and I'll skip those ways the same way as `HERO_SURFACES`.
- **trees**: a tree is in the lake at (601.4, 1030.4), which fails the trees test.
