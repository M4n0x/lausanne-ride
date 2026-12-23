# Round 4 fixes: walls

The shots were taken at the inspectors' teleports (`views.json`), 1600×900, on static builds served on port 4301.

- `before/` is the round-3 build.
- `after/` is the final bake.
- `compare/<id>.jpg` puts before on the left and after on the right.

The before set has no shot for the five items the terrain agent handed over mid-round (flon-w11-03, gare-w11-18,
oldtown-w11-21, ouchy-w11-02, ouchy-w11-17), nor for slopes-w11-03 and slopes-w11-13. For those, see the QA
images in `reports/visual-qa/w11/`.

My final bake is the shipped terrain. It ran under `/tmp/terrain-pipeline.lock` in this order:

1. `walls/build.py`
2. `condition_corridors.py`, all stages, including the terrain agent's 15 and 16
3. `walls/build.py --heights`
4. `water/build_quays.py`
5. `landmarks/build.py`

## Systemic fix: terrain pyramids through retaining walls

**Numeric check.** `tools/terrain-steps.mjs` samples the exact triangulated surface along every wall, every 0.5 m:

- **Front:** 0.1–3.0 m in front of the face.
  - `peak` counts samples that stand more than X m above the rolling median along the wall (±2.5 m). That is a
    pyramid or wedge.
  - `above10` counts samples more than 1 m above the wall foot.
- **Back:** 0.7–5.7 m behind the face.
  - `dip` counts samples more than 0.3 m below the wall top.
  - `dipHidden` counts dips under the backfill cap; `dipVisible` counts dips beyond it.

The before and after files are `steps-before.json` and `steps-after.json`. The after counts are from the final bake.

| kind | walls | front peaks > 0.3 m | > 1 m | visible dips behind |
|---|---|---|---|---|
| drop, before | 498 | 17,553 of 192,863 (9.1 %) | 2,327 | 12,998 |
| drop, after | 715 | 10,979 of 261,228 (4.2 %) | 1,486 | 13,953 |
| bank, before | 554 | 3,829 of 164,263 (2.3 %) | 577 | 21,113 |
| bank, after | 579 | 3,201 of 158,796 (2.0 %) | 520 | 858 |
| osm, before | 49 | 1,062 of 26,554 (4.0 %) | 184 | 4,874 |
| osm, after | 46 | 1,114 of 25,036 (4.4 %) | 180 | 1,695 |

What changed:

- **Drop walls** (the way on top) now stand at the riding core + 2.9 m (`DROP_VERGE`). Stage 12 never moves the
  riding core, so before, a road vertex always shared a triangle with the ground in front of the face. That was the
  wedge in most of the flon, slopes and stfrancois findings.
- **Face rule.** A new stage-12 pass 2 runs twice over all walls. Every vertex within a cell diagonal (2.9 m) behind
  a face that is 8-adjacent to a vertex in front of it comes down to the lowest such front vertex. Riding, deck and
  lake cells are never moved. 7,255 cells move by this rule.
- **Backfill cap.** The trough this digs is covered by a cap at the wall top, up to 5.7 m deep (per point, it stops at
  way edges and footprints).
  - Drop walls: stone, in the wall mesh.
  - Bank and osm walls: a grass-coloured mesh, `walls:ground-grass`.

The drop-wall rate halved. Visible dips behind bank walls fell from 21,113 to 858.

Some front peaks remain. They are front-side ground the rule can't move: riding cells, and slopes running along the
wall.

**Terrain's façade check** (`pipeline/terrain/facade_check.py`), after my final bake: 8.1 % wedge samples
(21,914 / 270,444; > 1 m: 2,152). That is unchanged from the terrain agent's 8.1 %. The file is
`facade-check-after.json`.

## Per finding

| id | status | note |
|---|---|---|
| flon-w11-07 ×8 | improved | The wedge at the right-hand drop wall has gone; the bank now meets the road edge. `compare/flon-w11-07.jpg` |
| slopes-w11-04 ×8 | improved | The mound in the foreground has shrunk. The park at the inspector's pose looks unchanged otherwise. `compare/slopes-w11-04.jpg` |
| stfrancois-w11-02 ×6 | improved | The tall grey pyramids on the left have gone, but a low green sawtooth remains at the foot of the bank. `compare/stfrancois-w11-02.jpg` |
| ouchy-w11-01 ×5 | not reproduced | I see no wall wedge at this pose before or after; the bank is natural ground. `compare/ouchy-w11-01.jpg` |
| flon-w11-05 ×3 | improved | No wedges along the stone wall. The building on the right changed too, but that is the buildings agent's work. `compare/flon-w11-05.jpg` |
| stfrancois-w11-10 ×3 | not fixed | The stair corner looks the same. Those slabs are the heroes' stair, not my walls. `compare/stfrancois-w11-10.jpg` |
| oldtown-w11-02 (wall cases) | improved, one regression | The Curtat wall wedges are gone. A new green mound shows beside the hedge on the right: a façade-apron bank wall (see slopes-w11-05) was removed there, and the DTM bank is no longer behind a wall. `compare/oldtown-w11-02.jpg` |
| gare-w11-05 (wall cases) | not fixed | The big spikes on the right are a 19 m DTM plateau at about (−560…−600, −556…−575): orig 465 → 484 m. In the before shot, a long building stood on it. In the current buildings data it is gone, so the plateau reads as a cliff. My drop wall stands on its rim (capped at 6 m). For buildings and terrain. `compare/gare-w11-05.jpg` |
| gare-w11-03 | not mine | A raycast says the "wall" across Place de la Gare is `buildings:2,4 3,4 2,5 3,5` at y ≈ 449 m: a low, stone-textured building footprint. For buildings. `compare/gare-w11-03.jpg` |
| slopes-w11-05 | fixed | A new rule drops bank walls with a building footprint within 3 m behind. Those are the DTM banked against a façade (stage 15 seals that), not retaining walls. The wall and mounds in front of LA DÉGRIFFONNE have gone, and the shopfronts show. `compare/slopes-w11-05.jpg` |
| gare-w11-07 | not mine | A raycast says the floating brown beam is `buildings:4,2 5,2 4,3 5,3` at y ≈ 496.7 m. For buildings. `compare/gare-w11-07.jpg` |
| oldtown-w11-08 | not mine | None of my walls is within 25 m. The Esplanade parapet belongs to the heroes. `compare/oldtown-w11-08.jpg` |
| oldtown-w11-01 | improved | The 4 m ramp in the mouth was the vertex row just outside the headwall, which kept the hill's height. Stage 12 now lowers a 2.9 m apron in front of each portal mouth to road level. The tunnel opens onto its lit box. The grey fins flanking the portal remain: there are wall gaps there for footway 127678457 and the Place du Tunnel footways. `compare/oldtown-w11-01.jpg` |
| gare-w11-04 | improved | Rail ballast drapes on the heightfield, so the box dug under the tracks pulled the sleepers through the ceiling and opened the pit. Portal boxes now stop 3.5 m short of ground rail tracks (`public/data/rail/rail.json.gz`, non-bridge, buffered 2.5 m). Fraisse is now north d = 3 and south d = 0 (dark opening, no dig), and the pit and ramp are gone. The same rule shortened Avenue d'Ouchy (274137051) and 45873086. `compare/gare-w11-04.jpg` |
| gare-w11-14 | not a wall bug | The wall is the bank of footway 46612413. Per OSM, the footway turns west at (−883, −420) and runs along the rail embankment, 3 m from the wall. From the chase camera the turn is hidden by the house, so it reads as a dead end. `compare/gare-w11-14.jpg` |

### Items handed over by the terrain agent

| id | status | note |
|---|---|---|
| flon-w11-03 | fixed | A guard parapet rings the Voie du Chariot shaft (`SPOT_RINGS`, centre (−389, −771), r 7 m), with colliders. The only gap is the NW entrance, where steps 1380921254 and footway 1380921255 go down. It is flagged `nt`: stage 12 leaves the shaft's ground alone and it has no backfill cap. `after/flon-w11-03.png` |
| ouchy-w11-02 | not fixed | Out of time. The crater (−815…−811, 667…669) is below lake + 0.5 m, so stage 12 can't touch it. It would need an `nt` ring like the Chariot one, plus a portal for the underpass mouth. Portals are skipped at y < lake + 2 m (the Vidy rule), and that would need relaxing. Not visible from the teleport pose. `after/ouchy-w11-02.png` |
| slopes-w11-03 | improved | Avenue d'Ouchy's box now stops before the SBB tracks: north mouth d = 0, south mouth d = 5. That removed the "solid wall inside" and the dug pit. Fins between the headwall and the flanking walls remain, as at Barre. `after/slopes-w11-03.png` |
| slopes-w11-13 | not fixed at this pose | Ground shader, two changes, cache key `terrain-ground-v7-*`. Unpaved ground steeper than about 10° that is not a way or area is no longer read as pavement from the photo; it becomes grass and earth. On steep banks, grass and soil now replace pale gravel. The Quai Jurigoz verge at the teleport still renders pale, so it is probably inside a paved area mask (rail yard landuse). For roads/surfaces. `after/slopes-w11-13.png` |
| gare-w11-18 | not fixed | Green smudges on the Place de la Gare paving remain. Out of time. |
| oldtown-w11-21 | not fixed | The Bugnon campus slopes are still pale. Out of time. |
| ouchy-w11-17 | not fixed | Out of time. The garden is the orthophoto, and the drum belongs to the heroes. |

## Tests

- `node --test test/terrain-corridor*.test.js test/landmarks*.test.js test/walls*.test.js`: 15 pass, 0 fail.
- `npm test`: 330 tests, 328 pass, 2 fail. Neither failure comes from walls or terrain:
  - "bridge piers block riders underneath": Grand-Pont opening 16.36. `bridgeLayout` / `slidePiers` place piers
    from `struct.under`, not the heightfield. `src/world/roads/bridges.js` and `roads/bridges.json` were being
    edited by the roads agent during the run (08:25–08:27). For roads.
  - "trees: in lake 601.4, 1030.4": the terrain agent reported the same failure. For trees.
- Robot `node tools/robot.mjs --quick --out reports/robot/w11-walls`: 88 actionable spots (97 in w10c, 108 after the
  terrain round), **0 `walls:` blockers**. Ways 99.9 %, docks 21/21.

## Budget

- Draw calls: **+1**, the `walls:ground-grass` cap mesh for bank and osm walls.
- Triangles: walls 101,492 (round 3: about 87,600) plus caps 4,282.
  - The increase is the drop-wall caps and skirts, plus more drop walls: 715 now, 498 before. Standing further from
    the road, the verge test finds more falls.
  - Total about +18 k triangles, static and merged.
- `walls.json.gz`: 77.7 KB (round 3: about 65 KB).
- No runtime allocations added. The shader change is a few ALU ops in the existing near path.

## Notes for other owners

- **Buildings:**
  - gare-w11-03: the low stone block across Place de la Gare is a building footprint.
  - gare-w11-07: the brown beam is a building part.
  - gare-w11-05: a long building on the 484 m DTM plateau at about (−560…−600, −556…−575) vanished between
    round 3 and now; was it dropped on purpose?
- **Heroes:**
  - oldtown-w11-08: Esplanade parapet corner.
  - stfrancois-w11-10: stair slabs.
- **Roads / surfaces:**
  - slopes-w11-13: the Quai Jurigoz verge is in a paved mask.
  - The Grand-Pont pier test failure is yours.
- **Terrain:**
  - Wall detection in `walls/build.py` reads the current `height.bin`, which already holds the previous stage 12.
    So the wall count moves between bakes: 1,346, then 1,104, then 1,352. A stable fix would be to detect on a
    pre-stage-12 heightfield; not done.
  - The fins beside portals and wall gaps (Barre, Avenue d'Ouchy) are hill cells next to road cells at the way gaps.
    Stage 14 or 15 style smoothing across the gap would be needed there.

## Files changed

- `pipeline/walls/build.py`:
  - `DROP_VERGE` and per-kind offsets;
  - backfill up to 5.7 m;
  - façade-apron rule for bank walls;
  - rail-track cut for portal boxes;
  - `SPOT_RINGS` (`nt`).
- `pipeline/terrain/condition_corridors.py`, stage 12 only:
  - pass 2 face rule (depth ≤ 2.9 m);
  - portal mouth apron;
  - skip `nt` walls.
- `src/world/walls/index.js`: backfill caps (stone for drop walls, a grass mesh for bank and osm walls); +1 mesh.
- `src/world/terrain/ground-shader.js`: bank and steep-bank palette (slopes-w11-13); cache key v7.
- `tools/terrain-steps.mjs`: new numeric check.

## Final bake (after the buildings agent restored Montbenon 1038)

This section replaces the numbers above.

**Montbenon rim wall (gare-w11-05): fixed.** `compare/gare-w11-05.jpg`
- New tool `tools/building-facades.mjs`. It reads the render mesh (`buildings.bin.gz`) and outputs every
  near-vertical wall at least 2 m tall. It sees open structures that have no footprint ring or collider, such as 1038.
- `walls/build.py` now drops drop-wall points that have a façade 0–5 m in front of their face, on the low side.
- That removes the 6 m rim wall in front of 1038's downhill façade. The restored building now closes the rim, with no
  grey block and no spikes.

**Final counts**
- Walls: 1,070 (osm 51, drop 471, bank 536, portal 12). `walls.json.gz` is 65 KB.
- Front peaks over 0.3 m: drop 5.2 %, bank 2.0 %, osm 4.3 %.
- Visible dips behind walls: drop 6,940, bank 1,030, osm 1,599.
- Walls with any wedge: 679.
- Façade check: 8.0 %.

**Checks**
- `CI=true npm test`: 330/330.
- Robot `--quick`: 88 actionable spots, 0 `walls:` blockers.
