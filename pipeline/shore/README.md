# Shore of the lake, piers and basins with an outline

```
.venv/bin/python pipeline/shore/build.py     # → public/data/shore/shore.json (41 KB); needs data-raw/osm and the half-metre surveys
```

`traced.json` is a source, not a product: everything in it was read by hand off the aerial photo (SWISSIMAGE 10 cm, summer 2023) and the
laser survey (swissSURFACE3D), in local metres. Heights are over the lake (372.13).

| key | what | drawn / ridden by |
|---|---|---|
| `shores` | 42 stretches that are *not* a quay wall: `riprap`, `gravel`, `ramp`. Walk along `pts` with the lake on the right; `w` = width of the strip, `cope` = width of the slabs along the paving's edge, `both` = stones on both sides (a spur). With `wall` (its thickness) a stretch has a parapet instead of slabs, `high` over the paving: `pts` then follow the parapet's face on the lake as `[x, z, top over the lake]` (Quai de Belgique, twelve pieces, laser of 2025; from the ramp at x -373 to x -288 the laser flew over the city's building site of spring 2025, there the photos of 2020 and 2023 count: the city rebuilt all 1.2 km of the wall from 2015 to August 2025, true to the old one). `kind: wall` has no stones before it, the wall stands in the water | `src/world/shore`; `shore.py` for all others |
| `quaysteps` | the flights down to the water in the ten openings of that parapet: `[x, z, direction down x, z, top over the lake, steps, id, width if not `w`]`; `cheek`: thickness and height of the slim wall that goes down beside each, on the side away from the long wall | `shore.py` `quay_flights()`: `pipeline/stairs` builds them; `cheeks()`: `src/world/shore` |
| `decks` | piers, landing stages, the bathing deck: axis `a` (land) → `b`, width, height at both ends, material, ladders, rails, fenders | `src/world/shore` |
| `pedalos`, `swim.buoys` | pedal boats on the beach of the hire (solid; people walk round them: re-run `pipeline/people` when they move, no bench stands among them: `pipeline/props`), buoys round the bathing zone | `src/world/shore`; check: `tools/pedalo-check.mjs` |
| `boats`, `boxes` | boats at the Vieux-Port one by one; inside `boxes` they replace those the detector found | `pipeline/boats/build.mjs` |
| `basin`, `labyrinth` | Place de la Navigation: water level, steps, jets, footbridges; the pattern in dark red stone | `src/world/shore` |
| `fountains` | the other fountains that the map gives an outline: height and thickness of the rim | `src/world/shore` |

Who reads it, through `shore.py`:

- `pipeline/water/build_quays.py`: no quay wall where a strip lies (`no_quay`; the strip is on the lake's side of `pts`).
  Nor on a natural bank (`banks`, w19): 1 to 2.5 m inland the survey lies less than 1.2 m over the lake and 6 to 12 m inland more than 1 m higher, over
  14 m or more of the shore. Such banks had a wall wherever a path ran within 25 m, and the ground was raised to it: a ridge between path and water.
  Pieces of quay under 14 m left over beside a bank go too (`stumps`): they were never drawn, only the ground knew them.
- `pipeline/props/build.py`: the map's `barrier=wall` along a promenade with stones in front is the quay's own edge, level with the paving, so
  no 1.4 m wall there (`open_edge`); no round fountain for one with an outline (`OUTLINED`).
- `pipeline/boats/build.mjs`: piers drawn here are no pontoons.

`shore.json.ways` holds the walks and steps along the stones: `stones()` (`src/world/shore/layout.js`) lays none on them.

`build.py` moves the edge of the promenades from the line drawn on the photo to where the survey starts to fall (up to 4.5 m inland, 1 m out) and
gives every station the height of the paving behind it.

A change to `traced.json` needs `build.py`, then `build_quays.py`, `props/build.py` and `boats/build.mjs` (all in `pipeline/rebuild.sh`).

The parapet concerns more than this layer. `shore.py` answers for it: `along_parapet()` (walls and railings of others that would double it are left out), `beside_parapet()` (benches, people and trees
keep off it), `quay_ground()` (the paving reaches it on one level, nothing rises above the steps). In the game `layout.js` `quayCuts()` hands its line to the ground, which is cut along it like
along a retaining wall.

## The fountain of the Olympic Museum (w19, report 108)

Way 339382766 stays in `traced.json` and `shore.json`, but it is not drawn from its outline: lines and heights of its four basins, its walls and its four
masts are in `src/world/shore/olympic-plan.js` (laser survey 2025, aerial photo), the model in `olympic.js`. The ground is cut out under it (`groundPools` in
`layout.js`), the wall of the slope ends beside it (`NOT_WALLS` in `pipeline/walls/build.py`), and its water tap is not a fountain of the props layer.
