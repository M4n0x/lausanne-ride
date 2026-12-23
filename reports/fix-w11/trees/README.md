# Trees, round 4

Shots: `before/<name>.png` and `after/<name>.png` in this folder. Where there is no before shot here,
"before" is the inspector's image in `reports/visual-qa/w11/`.

| id | status | shots | note |
|---|---|---|---|
| ouchy-w11-06 | fixed (data) | ouchy-w11-06 | Grates only where the whole disc is on a rendered paved square: 71 map-wide (Flon 14, St-François 13). Many paved pavements now have none. |
| ouchy-w11-04 | fixed at p134, p053; shed not reproduced | ouchy-w11-04, ouchy-04-p053, ouchy-04-shed | 3.4 m headroom over paths; low spruces and cedars beside ways became high-crowned pines; trunks 1.5 m off buildings and walls. |
| gare-w11-13 | Mornex: not floating; junction not reproduced | gare-13-mornex, gare-w11-13 | The Mornex trunk stands on the ground (close-up checked); the stone pyramids around it are terrain/walls. Florimont courtyard and Petit-Chêne sign not re-shot. |
| ouchy-w11-12 | fixed | ouchy-w11-12 | Crowns keep 3 m clear of the columns (4 trees dropped). |
| ouchy-w11-05 (canopy) | not verified | none | Only building footprints are excluded; a canopy that is not a footprint is not covered. |
| flon-w10-24, flon-w11-24 | fixed at p072 | flon-w10-24 | Headroom rule. p006 M1 footway not re-shot. |
| slopes-w11-26 | fixed at p003 | slopes-w11-26 | Headroom rule. |
| flon-w11-17 | strips and stump fixed; Montbenon improved (not re-shot) | flon-w11-17 | Cause: raised poplars lifted the foot of the trunk. Conifer whorls are now ragged. |
| slopes-w11-16, gare-w11-15 | improved, not re-shot | none | Grate rule above; raised-poplar fix removes floating pieces. |
| stfrancois-w11-23 | improved | stfrancois-w11-23 | Trunks and crowns kept off walls (walls.json). Hedge core belongs to grass. |
| slopes-w11-17 | not re-shot | none | Hedge cores belong to grass. Trees on paving outside squares still have no pit. |
| ouchy-w11-26 | not fixed | ouchy-w11-26, p165-quai-de-belgique-chase | Purple twigs and plane-trunk look unchanged. |
| oldtown-w11-25 | not fixed | none | Limb shape unchanged; fewer limbs reach walls because crowns are narrowed beside facades. |
| flon-w11-33 (foliage through facade) | improved, not re-shot | none | Crowns narrowed beside facades. |
| gare-w11-26 | not trees | none | Hedges: grass. |

## Tests
`node --test test/trees*.test.js`: 7 pass. `npm test`: 323 pass, 2 fail (bridge piers block riders; render geometry budget), neither in the tree tests.

## Budget
2-3 tree draw calls, under 1 ms per view (`measure.mjs`), fewer triangles than round 3. 20,526 trees (was 21,100).

## For other owners
- terrain / walls: stone-textured pyramid spikes in front of the facade at Chemin de Mornex (about x -531, z -540).
- grass: dark hedge cores (slopes-w11-17, gare-w11-26, Rue Mathurin-Cordier).

## Follow-up: grates by drawn surface, decks, tests
This replaces the grate rule and test numbers above.
- Surface under each trunk: roads-layer triangles first; on bare terrain the grass mask, the terrain shader's green test (`pipeline/trees/green.py`), banks, else paving.
- Counts (20,370 trees): lawn (mask) 4,011; green terrain 14,080; bank 759; paved terrain 1,217; slabs 112; pavers 105; gravel 85; asphalt 1. Result: 1,236 grates, 284 gravel pits.
- Shots: `grates/before-after.png` (two sidewalk trees, one Jetée d'Osches lawn tree).
- `pipeline/trees/green.py` must run before `build.mjs` (writes `data-raw/trees/green.bin`); rerun both after the ground imagery or grass mask changes.
- Hero decks and solids are excluded (7 trees); Terrasse Jean-Monnet re-shot: `grates/after/monnet-deck.png`. Mon-Repos: `grates/after/mon-repos.png`.
- Tram clump at Place de l'Europe: not a tree (none within 7 m); it looks like a grass-layer hedge (about x -269, z -754).
- Tests: trees 7 pass; `npm test` 330 pass, 0 fail.
- For terrain: street trees whose ground is painted grass under their crown get no grate, because the player sees grass.
