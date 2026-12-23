# Wave 14, integration

M2 entrances (`../fix-w14/metro/`), real shop logos (`../fix-w14/logos/`), and the Pont Bessières lesson applied to
the other bridges: decks and the streets that meet them stand at their surveyed height.
Before/after sheets: `m2-before-after.jpg`, `logos-before-after.jpg` (local only), cameras in `views.json`.

## Found and fixed while merging

| what | cause | fix |
|---|---|---|
| Streets 1–2 m off at both ends of Grand-Pont, Chauderon, Marc-Dufour | bake and approach ramps fed each other; the smoothing pulled a street down to the one below its wall | `condition_corridors.py`: approaches are not frozen ground, corrections fade out locally, survey cliffs at deck ends are bridged; `build_roads.py`: `DECK_END_Y` |
| Walls in the path of metro trains: Grancy, 8 on the m1 | a path's edge wall was placed 5 m out, on the tracks | `walls/build.py`: `on_metro`, `RAIL_DROP`; tested |
| Tunnels and metro stairs looked filled in for ~4 s after the start, and always at low quality | the ground cut-outs loaded with the lawn mask | `loadGroundHoles` at boot |
| Black shapes in the grass at Délices, Vigie | the tunnel's dark box ran 9 m in whatever the ground above it | `recessDepth`, `PORTAL_CAP` |
| Slabs floating on stairs across a slope (CHUV) | treads had no sides below 40 cm; gentle stairs were 3 cm ripples | solid sides, 12 cm steps; fewer triangles than before |

## Checks (final build)

- `npm test` on the committed files only: 361/361. Console: no errors at five places, ready in 2.5 s locally.
- Robot: 517 km, docks 21/21, 69 actionable spots (w13: 67), wall-on-way 19 (20), stuck 0, fall-through 0.
- All six road tunnel runs pass; every M2 entrance is reached and the six open stairs are ridden down and up.
- GPU 4.4–6.5 ms per frame at five views (w13: 4.2–6.0). Ready in 5.0 s at 25 Mbit/s, 11.5 s at 10 Mbit/s (12.6).

## Left for the next round

Saw-tooth ground in front of diagonal walls (worst above Place de l'Europe); Juste-Olivier's south end; 19 shops
without a usable logo; station doors stay closed.
