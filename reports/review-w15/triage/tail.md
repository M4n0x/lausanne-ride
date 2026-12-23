
## Single places worth fixing on the main routes

| Place | (x, z, heading) | Problem | Finding |
|---|---|---|---|
| Place de la Gare, north side | (-433.8, -364.6, 1.171) | Stone blocks 1.4 m high in front of the shops and at the foot of Petit-Chêne | gare-07 |
| Rue Pierre-Viret | (51.3, -849.7, 2.229) | Cobble patch across the uphill lane, and a concrete beam floating above | new, oldtown-08 |
| Rue du Grand-Pont, north end | (-283.4, -825.7, -0.644) | Kite-shaped pale patch in the lane; a white dash over the yellow line | new |
| Rue de Genève | (-429.3, -857.6, 1.922) | Pale tram slab lying across the lane, then a long blank wall | flon-13 |
| Place Saint-François, UBS | (-89.5, -578, -1.32) | Stone discs in the air and a stone fin | stfrancois-03 |
| Avenue de la Gare | (-156, -335, -1.46) | Blank grey block floating across the street | gare-13 |
| Rue Saint-Martin | (174.2, -744.5, 2.096) | White diagonal fan across a façade | stfrancois-09 |
| Avenue d'Ouchy underpass | (-96.8, -103.7, 0.828) | Crumpled wedges on both sides of the tunnel mouth | slopes-01 |
| Avenue d'Ouchy, Le Sémaphore | (-56.8, -210, -2.915) | Tree through the awning | gare-14 |
| Passage de l'Hôtel de Ville | (-81.1, -845.3, 0.983) | Exit half closed by a grey wall | oldtown-22 |
| Esplanade de Montbenon | (-453.6, -678.6, -3.007) | Fountain trough across the path | flon-10 |

## New or worse since w13

- **Patches on the asphalt:** Rue Pierre-Viret, Rue du Grand-Pont and Quai Jurigoz (85.6, 101.8, -0.87) had none in w13. All three have the cause of row 1. Wave 14 changed street and bridge heights, which is the likely trigger; I did not test that.
- **Mon-Repos, east wall** (690, -559.5, 1.878): the green saw-teeth are larger than in w13. This belongs to the walls fixer.

## What I did not check

- People and traffic move, so stills only show one moment. The findings about walkers passing through things, the skirt and the shoulder strap were simply not visible this time.
- Findings with several examples were checked at two or three of them, not all.
- I looked at the pictures only as side-by-side sheets, with crops where needed. No photo comparison, no robot run, no tests, no benchmark, no night or rain views.
- None of the suggested fixes has been tried. The causes of rows 2, 15, 16, 17 and 19 come mostly from the pictures and earlier reports, not from tracing code.
- The ribbon measurement uses the committed w14 code, computed without a browser. It does not include the depth offset that hides the first few centimetres, so the visible area is smaller than 8,460 m².

## Files here

- `open.json`: the causes in machine-readable form. `report.py` holds every judgment and rebuilds this page together with `tail.md`.
- `sheets/`: before and now pairs, 10 per sheet. `now/`: single pictures. Together they are about 80 MB, so leave them out of the commit.
- `probe.mjs`: names the mesh under a screen point. `poke.mjs`: measures ribbon area under the terrain.
