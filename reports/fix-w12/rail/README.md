# Fix wave 12 — rail

Shots come from a static build on port 4311 with `?skipIntro&nohud&railNow&railAt=300`; the views are in `views.json`.
- `before/` is the round-4 rail data on the current roads data.
- `after/` is this round.

## slopes-w12-05 (high): lattice mast and truss through footbridge 1356399201 — fixed

| | before | after |
|---|---|---|
| inspector's view | `before/slopes-w12-05-footbridge.png` | `after/slopes-w12-05-footbridge.png` |
| from above | `before/footbridge-from-above.png` | `after/footbridge-from-above.png` |
| straight down | `before/top.png` | `after/top.png` |
| from the side | `before/footbridge-side.png` | `after/footbridge-side.png` |
| track level | `before/juste-olivier-track-level.png` | `after/juste-olivier-track-level.png` |

The footbridge deck was already in the clash checks in round 4, so this was not a missing deck. In plan, the portal at (160, 89.6) → (175, 60.8) ran parallel to the footbridge, 9–13 m from it. Its girder, at 454.5, stood about 3 m above the walkway. From the ramp, that reads as steel running through the bridge.

Changes in `pipeline/rail/build.py`:
- **Headroom above every deck.** No catenary steel may stand less than 2.6 m above a footbridge deck or 4.6 m above a road deck. `deck_check.py` applies the same headroom.
- **No portal alongside a bridge.** A portal girder within 30° of parallel to a deck, closer than 12 m and reaching above the deck, is not built. Single masts with cantilevers carry the wires there.
  - This replaced the Juste-Olivier portal and the Pont Marc-Dufour portal with slim masts.
  - It did not shift portals elsewhere. A first version did: moving the portal along the line moved 14 portals in the station.
- **Twin cantilevers share one mast.** A new single mast within 2 m of an existing one now joins it and carries a second cantilever. This also merged 4 doubled masts the round-4 data had near x −500 and −820.
- **Lower system height under decks.** At the bridge-edge supports the messenger now sits 0.15 m above the contact wire (was 0.45 m). Roads raised the Juste-Olivier deck, which now leaves 0.21 m under it.
  - `wires.js` no longer bows a short low span upwards.

Results:
- `deck_check.py`: 0 masts, portals, cantilevers, anchors or wire spans in any deck or its headroom. Before this round: 0 / 0 / 0 / 0 / 2.
- Portals 58 → 56, masts 114 → 115.
- Changed masts and portals are all near Juste-Olivier (x 160–175) or Pont Marc-Dufour (x −1210 … −1169), plus the merged doubles. Nothing else moved.

## Tests
- `node --test test/rail.test.js`: 9/9 pass. This includes the deck-clearance test from round 4.
- `npm test`: 333/335 pass. Both failures are outside rail:
  - `buildings: shopfront panels match the signs layer`;
  - `traffic-wires: poles stand off the carriageways…`.

## Budget
- Draw calls unchanged (6).
- Triangles: −2 lattice portals, +1 mast in net. Slightly fewer.
- `rail.json.gz`: 69,426 → 69,561 B.
- `colliders.json`: 36,794 → 36,671 B. This is fence gaps following the current roads data.

## For roads
- The finding also mentions the footbridge's south ramp railing splitting into a detached floating double-rail stub. That is roads geometry.
- `chain/32270967`, the footway at x 1086, z −48, still sits at rail level across tracks 861/961, as noted in round 4.
