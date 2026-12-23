# Wave 15: landmarks against photos

`sheet-1.jpg`, `sheet-2.jpg`: photo | before | after (local only, they contain photos). The "before" pictures of
Château Saint-Maire, the Rumine towers and the mudac come from an older build with other light: compare shapes there,
not brightness. Trees are hidden in several "after" pictures. Photos and game views do not share the exact camera.

## What changed

| Place | Now | Still different |
|---|---|---|
| Château d'Ouchy | rubble tower, paler stone, green-capped turret, dark veranda | simpler sculpture and dormers |
| Aulac / Angleterre | cream front, patterned slate, clock tower; quieter red roof | simpler dormers and clock tower |
| Avenue d'Ouchy (survey 2656) | White Horse, Aulac side front and Coop corner as separate houses; the loose triangle is gone | walls greyer than the photo; Rue du Lac side is guessed (no photo) |
| Saint-François | greyer stone, Poste's north-west pavilion has its real front | banks and Poste flatter and browner, much less sculpture |
| Château Saint-Maire | darker brick, deep corbels, gallery windows, turrets | small annexes simplified |
| Palais de Rumine | triple arcade, open belvedere towers, warmer stone | big carved figures at the entrance missing |
| Hôtel de Ville | warmer stone, plain frieze, brown roof, rendered belfry | dark in shade, joints too coarse |
| Musée Olympique | panes reflect, deeper louvres, greyer marble | |
| mudac / Photo Elysée (survey 2778) | new cube with slit, sign and collider | north and west slits are invented (no photo) |
| MCBA | deeper fins, greyer brick | |

The cube is 43 × 44.1 m and 15.6 m high above a forecourt at 447.2 m. The height comes from fitting a camera to one
photo (15.7 m); no published height was found. When last seen, the ground east of it was still an open pit.

## Cost

| Triangles | near | far |
|---|---|---|
| hero-ouchy | 316,765 → 339,791 | 33,156 → 35,253 |
| hero-stfrancois | 202,226 → 221,587 | 21,289 → 21,618 |
| hero-palud | 62,260 → 72,646 | 8,706 → 9,272 |
| hero-lakeside | 29,232 → 32,928 | 1,602 → 1,806 |
| Sum | about +56,500 | about +3,200 |

No materials, meshes or textures were added, so no extra draw calls are expected; this was not measured before/after.
The hero-ouchy near limit in its test went from 320k to 345k.

## Data

- `stfrancois.json`: only the styles of three Poste facets (3, 18, 28) were patched. `design.mjs` has the same rules and
  gives the committed style for every facet; the full build was not run.
- `lakeside.json`: rebuilt; the only difference is the new mudac site.

## Checks

All 380 tests pass. All views loaded without console errors. Not checked: riding into the cube's collider, night and
other weather, a production build, the opening flight past Plateforme 10, the Poste's west side close up.
