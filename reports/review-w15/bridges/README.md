# Bridges at their surveyed height (wave 16)

Baseline: commit 484bb97. Pictures: `before-after.png`. Source of every height unless marked: the classified laser points of
swissSURFACE3D 2025 (swisstopo), read from the side bridge by bridge, then checked in the game from below and from the deck.

## To merge

1. Apply `bridges.patch` and rebuild (`all`). **Then run two builders the script does not run**, and the shop fronts again:
   `.venv/bin/python -I pipeline/buildings/collider_patch.py`, `node pipeline/buildings/deck_cuts.mjs`,
   `node pipeline/buildings/shopfronts.mjs`. Without them two Grand-Pont footbridges run into buildings and tests fail.
2. Of the files being edited elsewhere I touched two:
   - `pipeline/walls/build.py`: one number in `heights()` (`h - 0.3` is now `h - 1.2`), so that a wall under a bridge stops below its deck.
   - `pipeline/terrain/condition_corridors.py`: two constants (`EXACT_GUARD`, `DECK_SIDE`), one id in `NO_CARVE`, the guard part
     of stage 7b (`other()`, `shut`), the block `side` / `by_deck` after the carve, and `& ~by_deck` in stage 9. No tunnel parts.
   - `src/world/walls/colliders.js`: not touched.
3. `deck_survey.py` only needs to run again to add or correct a bridge (it needs the net and `laspy`).

**The Flon tower** needs a collider, no opening. It has one now (`solids` in `bridges.json`); the deck docks at it.

## What was wrong, what is there now

| Bridge (OSM way) | Before | Now |
|---|---|---|
| Flon 33819043, stairs 33819042 | ramp down to the street | level at 490.5-490.9 m to the lift tower; five flights round it, closed at head and foot |
| Building 1124: 414813179, 1330192747 | thin, falling | level at 494.7 m, stone parapets, gate at the roof terrace |
| Bonne-Espérance 32270967, stairs 32270971 | on the ground beside the railway | 466.3 m over the tracks, two flights down, rideable |
| Hospital 126788604 | on the valley floor | level at 579.5 m, 67 m long, to the door |
| House entrances 53636725, 53636731, 46893424, 46785016, 344984078 | in the area below | level to a door in the façade |
| Rôtillon 375289921, 375289903, 375289912 | ramps | level at 491.4 m, gates at the closed ends |
| Garage 241870268, Rumine 110450763, Villa Mon-Repos 242600609, 242600613 | ramps or missing | level to the door, piers on the ground |
| Grand-Pont footbridges 44613019, 23406978, 44647283 and stairs 909930463 | up to 4 m too high, through buildings | 492.4-493 m, open to ride through to Montbenon; stairs with two flights |
| Lifts: Lucy-Dutoit 44385864, Chauderon 700077601, 700077602, 83629360 | tilted | level, gate at the lift doors |
| Juste-Olivier 25748535 with both sidewalks, driveway 1266059880 | straight, up to 1 m off | the surveyed curve |
| Rue Voltaire 1163460895, 24814170, 315763508 | flat | stairs, deck, stairs |
| Lake: 32851945, 688498040, 24717834, 24838233, 85200445, 85200449 | flat on the water or tilted | the surveyed arch |
| Pont Bessières 5119055, 1576963663; Trabandan 1355620605 | flat | arch of 0.7 m; sidewalk level |

26 more bridges were measured and were right. General rules: a node shared by a surveyed deck and a street more than 1 m apart is
split; the robot no longer uses four closed ways (`exclude-ways.json`: 33819042, 375289903,
375289912, 110450763; the Grand-Pont ways 44613019 and 23406978 came off the list, they can be ridden again).

`test/bridges.test.js` fails if a deck leaves its line by more than 0.25 m, if a way joins it at another height, or if a gate, door or
lift tower is not solid. It fails on the baseline.

## Checks

Run on a fresh copy of 484bb97 with this patch, rebuilt as described above:

- `npm test`: 419 of 419, also with `data-raw` moved aside.
- `robot.mjs --quick`: 38 actionable spots (48 before), all ways reached, 21 of 21 docks, nothing stuck. One spot is not in the baseline:
  a single light touch of building 686 at (-644, -958). House, path and ground there are unchanged; the robot started there this time.
- `console-check.mjs` with seven places (in my working copy, same source): no errors.
- Every bridge looked at from below and from the deck.

## Guessed

- Rue du Simplon 1425301684, 1425301685, 1425301687: built after the flight. Heights from the station passage and the street.
- Doors and gates: the survey shows where a deck ends, not what closes it. Railing or parapet is read from the points.
- Piers stand where the points show one, elsewhere evenly spaced.

## Open

- 46829069 (walk with a glass roof): left as it was, the points show the roof and not the deck.
- 24717844 and 46824090: the points do not settle the deck, unchanged.
- The walkways of the Rôtillon and of building 1124 end at terraces the game does not have; hence the gates.
- Building 2834 beside the ramp to Montbenon seems to be gone in 2025 (ground at 485.7 m) but is still drawn.
- The ground under 46785016 is 0.8 m too high (the terrain smooths the wall beside it), clearance 1.8 m instead of 2.6 m.
- Below Chauderon at (-702, -984) the grass sinks by up to 2 m in a few cells after a rebuild; the terrain steps react to a wall that
  moved by 0.1 m.
