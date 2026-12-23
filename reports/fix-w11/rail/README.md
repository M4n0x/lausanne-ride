# Fix wave 11 — rail

Shots: static build on port 4311, `?skipIntro&nohud&railNow&railAt=300`, views in `views.json`.
`before/` was shot from the build before the change, `after/` from the build after it.

## slopes-w11-01 (high): catenary through the Avenue Juste-Olivier bridge. Status: improved (the remaining part is for roads)

- Before: `before/slopes-w11-01-juste-olivier.png`, `before/juste-olivier-track-level.png`
- After: `after/slopes-w11-01-juste-olivier.png`, `after/juste-olivier-track-level.png`
- Other bridges: `{before,after}/marc-dufour.png`, `{before,after}/chateau-sec.png`

Cause: the catenary placement in `pipeline/rail/build.py` did not know about road bridges.
It now reads `public/data/roads/bridges.json` (every structure within 15 m of a track) and applies these rules:
- **No mast in or under a deck.** No mast stands inside a deck footprint (+0.8 m) or under one.
- **No portal or cantilever through a deck.** No portal girder or cantilever arm runs through a deck.
- **No wire support under a deck.** Supports slide along the track to the next clear spot.
- **Wires pass under the deck.** Where they would touch it, they get a support at each deck edge (flag 3) with a reduced system height of 0.45 m in place of 1.4 m. `wires.js` interpolates this per support.

To check every road bridge over the line: `pipeline/rail/deck_check.py`.

| clashing with a deck | before | after |
|---|---|---|
| portals | 2 (Avenue Juste-Olivier, Pont Marc-Dufour) | 0 |
| masts + cantilevers | 2 + 2 (Chemin du Château-Sec) | 0 |
| wire spans | 16 (4 decks) | 6 (2 decks whose underside is below the contact wire, see below) |

What moved:
- **Avenue Juste-Olivier:** portal dropped (the spans on either side stay ≤ 31 m).
- **Pont Marc-Dufour:** portal moved 15 m west. Nearby, 1 mast was replaced by 2.
- **Chemin du Château-Sec:** the 2 masts moved about 6 m along the track, and the 6 masts after them moved by the same amount. 2 masts were added near x 1000.
- **Totals:** portals 59 → 58, masts 111 → 114.
- **Bridge supports:** 23 added.

Side fix: `wires.js` added the rail-top height twice, so the wires hung 0.17 m above the cantilevers and the pantograph heads. Fixed.

## Tests
- `node --test test/rail.test.js`: 9/9 pass. New test: masts, portals and cantilevers stay clear of all decks in `bridges.json`.
- `npm test`: 328/329 pass. The one failure is `test/trees.test.js`: "in lake 601.4,1030.4". It is not rail.

## Budget
- Draw calls unchanged (6).
- Structures: net −1 portal, +3 masts. Wires: +23 support points. Both negligible.
- `rail.json.gz`: 69,294 → 69,426 B.
- `colliders.json`: 36,880 → 36,794 B. This comes from fence gaps following the current roads data.

## For roads (bridge decks)
- **Avenue Juste-Olivier (`chain/25748535`):** the deck underside is only **3.5–5.1 m** above the rail top. That is lower than the trains (4.6 m) and the contact wire (5.3 m). The rails follow swissALTI3D, which is smooth here with no bump under the bridge. The wires cross the deck in the after shot for this reason. Raise the deck so the underside is at least rail top + 6.0 m:
  - top ≥ 454.3 over tracks 62/64 at (154, 56) (currently 451.8);
  - top ≥ 453.0 at (150, 66) (currently 451.2);
  - top ≥ 451.7 at (146, 76) (currently 450.6).
- **Footway `chain/1356399201` (beside it):** underside 4.9–6.0 m above the rail top. It needs about +1.2 m.
- **Footway `chain/32270967` (x 1086, z −48):** the deck sits at rail level across tracks 861/961, so trains pass through it. Either it is not a bridge over the line, or it needs raising.
- Rerun `.venv/bin/python pipeline/rail/build.py` after any of these deck changes. The wires adapt.

## For walls / terrain
The finding also names the triangular abutment seam ahead of the bridge and the "pyramid" spikes on the retaining wall left of the tracks; both are visible in `after/juste-olivier-track-level.png`. They are not rail geometry.
