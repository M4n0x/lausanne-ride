# Fix round 5 (w12): hero landmarks

Owner: the heroes agent (hero-stfrancois; this round also heroes, hero-gare and hero-palud).

- Build: `npx vite build --outDir /tmp/fix5-heroes`, served by `tools/static-server.mjs` on port 4313. The server has been stopped.
- Views: `views.json` and `views-extra.json`.
- "Before" images are the inspectors' own shots (`before/`), taken at the same coordinates. "After" images are in `after/`.

## Status per id

| id | sev | status | what changed |
|---|---|---|---|
| oldtown-w12-05 | high | **fixed (parapet collider)** | Esplanade du Château parapets: the collider was a zero-thickness line on the parapet centreline. It is now a solid strip of ±0.30 m per segment, which matches the drawn stone (0.22 m half thickness plus the 0.05 m coping, `PARAPET_HALF` in `src/world/heroes/parapets.js`), from below the ground up to the coping top. The bike (radius 0.45 m) is now kept 0.75 m from the centreline instead of 0.45 m, so the wheels, bars and rider stay clear of the visible stone. Before: `before/oldtown-w12-05-p044-chase.png` (rear wheel inside the wall). After: `after/oldtown-w12-05-p044-chase.png`. The "scrapes inside building walls" part is the generic building/walls on Place Marc-Louis-Arlaud, not a hero model: **for walls/buildings**. |
| gare-w12-13 | high | **fixed** | hero-gare stone, roof, glass and dark materials are now `DoubleSide` (with `shadowSide: BackSide`), in `src/world/hero-gare/materials.js`. A camera stepped inside the single-sided shell now sees closed walls and the roof underside, with no sky, no floating window bars and no floating roof block. Compare `before/gare-w12-13-p084-left.png` with `after/gare-w12-13-p084-left.png`. The blue-sky triangle at the east-wing eave corner (cu15) is closed too (`before/` and `after/gare-w12-13-cu15-crop.png`, full frames `*-cu15-canopy-wide.png`, plus `after/gare-w12-13-cu15-zoom.png`). It now shows the roof underside, a small dark notch where the cornice miters don't meet. That is acceptable at game distance; I did not weld the geometry. |
| flon-w12-14 | med | **fixed (new hero)** | Chapelle de Guillaume Tell (Montbenon) is a new hand-built model in the hero-stfrancois layer, `src/world/hero-stfrancois/chapel.js`, about 1.1k triangles. Generic footprint 874 is hidden. The model: ochre freestone ashlar on a darker plinth; a steep pyramidal red-brown tile roof up to the LOD2 apex (500.05 m) with hip ridges and a copper finial; a porch avant-corps with gable and roundel, archivolt and keystone, round-arched porch with iron gate and tympanum grille, and 3 steps; Mercié's Tell as a dark bronze silhouette inside; barred windows in stone frames; the fountain (bowl and trough) on the east wall. Reference: Commons *Chapelle de Guillaume Tell.JPG* (CC BY-SA 3.0, Sissssou), credited in `reports/hero-stfrancois/README.md`. The pipeline (`pipeline/hero-stfrancois/build.mjs`, `design.mjs` CHAPEL) finds the footprint, its frame, ground and apex, and adds two small colliders (steps, fountain trough); the generic footprint collider stays. Before: `before/flon-w12-14-p110-chase.png`. After: `after/flon-w12-14-p110-chase.png`, `-chapel-front-right.png`, `-chapel-wide.png`, `-chapel-back-left.png`. |
| stfrancois-w12-26 | low | **partly; not changed** | The round dark blotch on the Hôtel des Postes NW corner is not a decal or AO. It is the cast shadow of the wire-hung street lamp in front of the corner (the arm and lamp are visible in the inspector's `ex-w11-09-poste-corner.png`), so it is correct and I left it. The stepping side-chapel eave lip on Église St-François comes from two LOD2 lean-to roofs with different eave heights. I did not weld them this round (time). |
| oldtown-w12-15 | med | not done | Cathedral nave/aisle roofs (flat orange): no time this round. |
| oldtown-w12-16 | med | not done | Rumine shields "LIBERTE ET ATRIE" and the flat orange dome (hero-palud): no time. |
| oldtown-w12-27 | low | not done | Lady Justice and flower ring primitives, base wedge (heroes fountain): no time. |
| ouchy-w12-17 | med | not done | Musée Olympique curtain wall (hero-lakeside): no time. |

## Files touched

- Heroes layer:
  - `src/world/heroes/parapets.js`: `PARAPET_HALF`
  - `src/world/heroes/colliders.js`: parapet strips instead of line walls
- Hero-gare: `src/world/hero-gare/materials.js` (DoubleSide)
- Hero-stfrancois:
  - `src/world/hero-stfrancois/chapel.js` (new)
  - `build.js`: `roofUv` exported
  - `index.js`: builds the chapel into both LOD groups and hides its id
  - `colliders.js`: `HIDDEN_IDS` += 874
  - `pipeline/hero-stfrancois/{build,design}.mjs`
  - `public/data/hero-stfrancois/stfrancois.json`: 191 KB, adds `chapel` and 2 colliders
  - `test/hero-stfrancois.test.js`: chapel test
- Reports: `reports/hero-stfrancois/README.md` (photo credit, round-5 note) and this folder.

## Checks

- `node --test test/heroes.test.js test/hero-gare.test.js test/hero-stfrancois.test.js test/hero-palud.test.js`: 22/22 pass.
- `npm test`: 338/338 pass.
- Budgets:
  - hero-stfrancois near is 201.6k + 1.1k triangles (≤ 250k), far is 21.0k + 1.1k (≤ 40k).
  - Still 6 materials, so draw calls are unchanged.
  - stfrancois.json is 191 KB (≤ 300 KB).
  - No new textures.
  - The chapel is built once at load, so there are no per-frame costs.
  - The gare DoubleSide change adds no draw calls.
- Robot (`node tools/robot.mjs --quick --out /tmp/fix5-heroes-robot`):
  - Ways 99.9 %, docks 21/21, fall-through 0.
  - No cluster on any `heroes:parapet`, chapel or St-François collider, and none within 60 m of the esplanade or 30 m of the chapel.
  - One new single-detection `wall-on-way` at (−292.5, −288.2), blocker `hero-gare:station`, on footway 1006309927, 2.14 m off the way. The hero-gare collider walls are byte-identical to HEAD, so this round did not cause it. It is a corridor-mouth post of the station; noted **for hero-gare/roads** if it recurs.

## For other owners

- **walls/buildings:** the inspector's oldtown-w12-05 also mentions scraping inside building walls next to the esplanade (Place Marc-Louis-Arlaud side). Those are generic building and wall colliders, not hero ones.
- **roads:** the perron stripes on the Rumine steps (ways 342267473 and 1587109082) are still the roads ribbon (from round 4).
- **buildings:** the Rumine indoor ways should be on the exclude list (way ids in `reports/fix-w11/heroes/README.md`).
- **hero-palud / heroes / hero-lakeside:** oldtown-w12-15, -16, -27 and ouchy-w12-17 are still open.

## Nothing got worse

All hero tests and the full suite pass. The robot shows no new blocker from these changes (see above).
