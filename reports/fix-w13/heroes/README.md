# Fix round 6 (w13): hero landmarks

Owner: the heroes agent. This round covered hero-stfrancois, heroes and hero-palud.

- Build: `npx vite build --outDir /tmp/fix6-heroes`, served by `tools/static-server.mjs` on port 4313. The server is stopped.
- The "before" build was `/tmp/fix6-heroes-before`, the HEAD source with the shared data as it stood this morning.
- Views: `views.json` (befores), `views-grotte-chateau.json`, `views-chateau.json` and `views-after.json`.
- Images: `before/` and `after/` in this folder, 1600×900.
- Where my own before camera missed, the before image is the inspector's shot.

## Status per item

| id | sev | status | before → after | what changed |
|---|---|---|---|---|
| gare-w12-05 (gare-w11-06): Rue de la Grotte arch (hero-stfrancois, BCV 1131) | high | **fixed** | `reports/visual-qa/w12/gare/verify/w11_06-p026-rue-de-la-grotte-chase.png`, `before/grotte-chase.png` → `after/grotte-chase.png`, `after/grotte-inside.png`, `after/grotte-west.png` | OSM way 550669838 is `tunnel=building_passage`, a street with sidewalks on both sides. It had three faults, all fixed in `pipeline/hero-stfrancois/design.mjs` (bcv). (1) The LOD2 west face is missing the triangle between the passage head (490.18 m) and the eave (501.89 m), which made the inverted sky triangle; `fixFacet` adds it back. (2) A LOD2 partition 0.6 m inside the mouth left only a 1.7 m door across the carriageway, with sky slits beside it; `trimWall` drops it. (3) The ceiling was a downward face, which the pipeline throws away with roof undersides; a new `soffit` extra (`src/world/hero-stfrancois/extras.js`) adds a stone ceiling from 490.18 to 491.46 m, plus two jamb reveals that close the slits. |
| flon-w12-08 (flon-w11-09 / flon-w10-06): "château" 992 above Grand-Pont, a floating slab and hole between the turrets | high | **fixed** | `reports/visual-qa/w12/flon/verify/v-flon-w11-09-v-flon-w10-06-x28-chateau-hollow-roof.png` (inspector x28 camera), `before/chateau-close.png`, `before/c992-n.png` → `after/chateau-x28.png`, `after/chateau-zoom.png`, `after/chateau-close.png`, `after/c992-n.png` | The LOD2 top of 992 is loose slabs at 521.8, 522, 523 and 524.3 m with open edges. The 10 × 4.3 m slab at 524.3 m has all four sides open, so from the street it hovered between the turrets with sky under it. The generic building stays. The new `SKIRTS` step in the hero-stfrancois pipeline finds every open roof edge above 519.5 m and drops a wall from it to the roof below, 0.15 m into that roof. These are drawn in the mansard's dark brown-grey, both sides, and stored as `skirts` in `stfrancois.json`. The result is 14 quads (56 triangles). The slab now reads as a closed roof block. I couldn't confirm the building's name from the data (OSM way 44600728, `building=apartments`). |
| oldtown-w12-15: cathedral roofs flat bright orange | med | **improved** | `reports/visual-qa/w12/oldtown/w11-06c-cathedrale-west.png`, `before/cathedral-wide.png`, `before/cathedral-west.png` → `after/cathedral-west-insp.png`, `after/cathedral-wide.png`, `after/cathedral-west.png` | The roofs are the generic LOD2 roofs with the orthophoto and terracotta tint. The heroes pipeline now takes the cathedral's pitched LOD2 roof triangles: kind 0, within the outline, slope 14°–63°, below 568 m, so the tower and spire caps are left out. It stores them as `cathedral.roofs`, 1,132 triangles 0.08 m proud of the generic roof. `buildCathedral` draws them in the CC0 `roof-tiles` set, in weathered brown (`CATH_TILE`), darker below 545 m. They now read brown rather than salmon. They are still warmer than the inspector's "grey-brown slate", which matches the brown-red old tiles in the Commons photos. |
| oldtown-w12-16: Rumine shields "LIBERTE ET ATRIE" | med | **fixed** | `reports/visual-qa/w12/oldtown/w11-12c-rumine-portico.png` → `after/rumine-portico-insp.png` | The stroke font in `src/world/hero-palud/geom.js` had no `P`, so the letter was simply skipped. Added `P`, plus `C` and `D`. The shields now read LIBERTE / ET PATRIE. |
| oldtown-w12-16: Rumine left "dome" flat orange | med | **not fixed** | `reports/visual-qa/w12/oldtown/w11-12b-rumine-wide.png` | I darkened both the tower pyramid (`towerRoof`) and the LOD2 roof tiles (`roofs()`) in `rumine.js`, and the orange hip on the left of w11-12b didn't change. It is drawn by something else: another hero-palud piece or a generic building behind. I reverted both edits. Next step: hide layers one at a time at that camera to find the owner. |
| ouchy-w12-17: Musée Olympique curtain wall opaque navy | med | **not fixed** | `reports/visual-qa/w12/ouchy/v12c-w11-12-p057.png` | I tried lighter glass with more metalness and lower roughness in hero-lakeside. The shaded north wall still read flat, so I reverted it. A real fix needs the interior-mapped glass hero-flon already uses (the round-4 shop shader, kind `shaft`/`shop`) applied to the museum's curtain walls. |
| oldtown-w12-27: Lady Justice primitives, base wedge | low | **not done** | `reports/visual-qa/w12/oldtown/w11-27-fountain.png` | Out of time. |
| stfrancois-w12-26: St-François side-chapel eave lip | low | **not done** | — | Out of time. Round 5 traced it to two LOD2 lean-to roofs with different eave heights. |

## Files touched

- hero-stfrancois:
  - `pipeline/hero-stfrancois/design.mjs`: bcv `fixFacet`, `trimWall` and the soffit and jamb extras; `SKIRTS`.
  - `pipeline/hero-stfrancois/build.mjs`: the skirts step and `surfaceBelow`.
  - `src/world/hero-stfrancois/extras.js`: `soffit`.
  - `src/world/hero-stfrancois/build.js`: draws the skirts.
  - `src/world/hero-stfrancois/index.js`: builds the skirts into both LODs.
  - `public/data/hero-stfrancois/stfrancois.json`.
- heroes:
  - `pipeline/heroes/build.mjs`: `cathRoofs`.
  - `src/world/heroes/builders.js`: `cathedralRoofs`, and a `roofs` argument for `buildCathedral`.
  - `src/world/heroes/index.js`.
  - `public/data/heroes/heroes.json`: see the note on the data below.
- hero-palud: `src/world/hero-palud/geom.js` (glyphs).
- Tests:
  - `test/hero-stfrancois.test.js`: Grotte passage and roof skirts.
  - `test/heroes.test.js`: cathedral roofs.
  - `test/hero-palud.test.js`: every letter of every inscription has strokes.

**Notes on the data:**
- **heroes.json.** A full re-run of `pipeline/heroes/build.mjs` against today's shared data changed the parapets from 15 to 27 and moved 34 cathedral features by a few cm. That comes from other owners' uncommitted walls, terrain and roads work. I kept the committed `features` and `parapets` and spliced in only `cathedral.roofs`. The next full re-run will pick up that drift, so check the Esplanade and terrace parapets then.
- **stfrancois.json.** It was rebuilt from the current, uncommitted `public/data/buildings`, so the Poste changes slightly: 103 facets instead of 102, and one gap collider that moved and got a new id (`poste:9`, base 484.3 instead of 492.3). This follows the buildings rebake. If the buildings change is not committed, re-run `node pipeline/hero-stfrancois/build.mjs` after it is reverted.
- I did not touch `pipeline/landmarks/build.py`, so there was no terrain bake and I didn't need the lock.

## Checks

- All hero tests (`test/heroes.test.js` and `test/hero-*.test.js`): 50/50 pass, including the three new tests. The new Grotte test fails on the old data, because of the partition.
- `npm test`: 345/350 pass. The 5 failures are all outside the hero files and come from others' work in progress:
  - `crowd: fills the Ouchy quays…` (people);
  - `placement: shipped parked cars pass every rule` (traffic);
  - `render geometry fits the budget`, in `roads.test.js`: 682k triangles of roads;
  - `through-tunnels run on the grade…`, in `tunnel.test.js`, which is new and untracked;
  - `walls: no wall point on a rideable way surface`.
- Robot: not run this round. There are no collider changes: the Grotte partition was never a collider, the generic 1131 collider stays, and skirts and roofs are visual only.

## Budget

| | before | after |
|---|---|---|
| hero-stfrancois near | 201.6k triangles | 202.2k (BCV +179, skirts +56; the rest is the upstream Poste change) |
| hero-stfrancois far | 21.0k | 21.3k |
| heroes cathedral group | 59.6k | 60.7k (+1,132 roof triangles) |
| heroes draw calls | — | +1, the `tiles` material in the always-on cathedral group |
| hero-stfrancois draw calls | — | unchanged (skirts use `slate`, which was already there) |
| stfrancois.json | 191 KB | 195 KB |
| heroes.json | 16 KB (4.9 KB gzip) | 80 KB (19 KB gzip) |

No new textures and no per-frame work. Everything is built once at load.

## For other owners

- **buildings:** footprint 992 is not hidden. The skirts are tied to its current LOD2 top. If you rebake 992, re-run `node pipeline/hero-stfrancois/build.mjs`; the test checks that the 524.3 m slab still has four sides at least 1.5 m deep.
- **hero-palud (or buildings):** find what draws the orange hip on the left of the Rumine wide view (camera `[-68, 510, -1070, -12, 516, -1048]`). It is not `towerRoof` and not `roofs()` in `rumine.js`.
- **hero-lakeside:** the Musée Olympique curtain walls need interior-mapped glass (see hero-flon `layout.js` SHOP) rather than more metalness.
