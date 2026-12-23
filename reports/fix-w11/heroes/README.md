# Round 4 fixes: heroes (hero-stfrancois, plus hero-gare and hero-palud for this round)

After shots: `reports/fix-w11/heroes/after/` (views in `views.json`; static build served on port 4313). The before images are the inspectors' shots in `reports/visual-qa/w11/`.

| finding | status | before → after | note |
|---|---|---|---|
| stfrancois-w11-09 (Poste terrace, ×3) | fixed | `visual-qa/w11/stfrancois/p128-unnamed-chase.png`, `closeup/cu02-poste-corner-close.png` → `after/stfrancois-w11-09-chase.png`, `after/stfrancois-w11-09-side.png` | Flat LOD2 slabs < 1.2 m above the terrain (the terrace west of the Poste at 494.73 m, and a low one on the east side) are now walkable decks (`stfrancois-slab:*`). They are 1 m strips with ramps at open ends where the edge is 0.15–1 m high; the rider and walkers stand on the drawn surface. |
| gare-w11-02 (west wing hole) | fixed | `visual-qa/w11/gare/p094-avenue-william-fraisse-chase.png`, `verify/ex03-gare-west-roof-hole.png` → `after/gare-p094-chase.png`, `after/gare-ex03-west-roof.png` | Three single-sided upper walls of the west annex (above the lower roof, 453.3–458.8 m) had inward normals, which left a 14 × 5.5 m hole under the hipped roof. The pipeline now orients annex walls outward with a roof-cover test. |
| gare-w11-02 (hollow interior on the footways) | fixed | `visual-qa/w11/gare/p089-unnamed-chase.png`, `p084-unnamed-left.png` → `after/gare-p089-chase.png`, `after/gare-p084-chase.png` | The corridors the gare pipeline cuts through the ground floor for the 22 ways are now closed passages: plaster walls along the corridor edges inside the footprint, a skirting, and a ceiling 4.6 m above the floor (`gare.json` `interior`, built in the near LOD). The colliders and ways are unchanged. |
| oldtown-w11-11 (Rumine hall) | fixed (rider kept out) | `visual-qa/w11/oldtown/p079-unnamed-chase.png`, `v09a-rumine-inside-cam.png` → `after/rumine-portal-chase.png` | A collider (`rumine:hall`) closes the central pavilion, the centre block and the rear wing behind it (frame u 39.2–68.3, c −36…14.7). The portal at the top of the perron ends the ride. A free camera still sees the hollow inside. |
| oldtown-w11-12 (perron stripes) | not mine: for roads | `visual-qa/w11/oldtown/v10a-rumine-perron-steps.png` → `after/rumine-v10a-perron.png` | The dark striped column is the roads layer's ribbon for steps way 342267473 and footway 1587109082 (frame u ≈ 56, 2.2 m wide). It runs up the middle of the perron and shows through the hero treads. I tried clearing the treads above the DTM; it made no difference, so I reverted it. |

## Tests

- `node --test test/hero-stfrancois.test.js test/hero-gare.test.js test/hero-palud.test.js`: 15/15 pass.
- `npm test`: 327/328. The failing test is `data: enough trees …` (trees), which is not in these layers.
- Robot (`--quick`, /tmp/robot-w11): 516 km, ways 99.9 %.
  - Near Place St-François and the station: no new spots.
  - At Rumine: 2 new *fall-through* spots, where the robot starts routes on indoor ways that are now inside `rumine:hall` (see "for buildings / robot").

## Budget

- **hero-stfrancois:** no new geometry. Data grows 183 → 192 KB for the 45 terrace deck strips.
- **hero-gare:** near LOD +454 quads in the existing `stone` mesh (≈ +0.9k triangles, no new draw call). `gare.json` +~10 KB.
- **hero-palud:** one collider polygon.
- No per-frame work anywhere.

## For other owners

- **roads:** skip or clamp the ribbons under the Rumine perron: steps 342267473 (u 56, c 19.5–24.5) and footway 1587109082 (c 24.5–29.0). The hero treads and the `rumine:perron` deck carry that walk. This is oldtown-w11-12.
- **buildings / robot (`reports/buildings-fix/exclude-ways.json`):** add the Rumine indoor ways inside the closed hall to the exclude list. Some (95620988x) are already there; these are not yet:
  - 744363587, 744363588, 744363592, 744363593, 744363595, 744363600, 744363601, 744363602, 744363608, 744363609, 744363611
  - 956197553, 956197554, 956197568, 956209880, 956209881
  - partly inside: 744363591, 744363599, 744363605, 744363610, 956197550, 956197559, 956197565, 956197566, 956197567, 956197569, 956209882, 956209883, 956209890
- **people:** walkers should not be spawned on those indoor ways either.
- **Note on Vaud shields and dome:** oldtown-w11-12 also mentions the shields ("LIBERTE ET ATRIE") and the flat orange dome. Those are hero-palud texture and detail items; I did not take them this round.
