# Cathedral (wave 15)

Notre-Dame is now modelled whole instead of decorating the survey's box: open two-storey belfry with bell chamber,
corner turrets, pinnacles and onion; lantern tower with arcades, gables and the dark spire; flying buttresses, two window
rows, arcaded side turrets; glazed porch with its red spire and the painted portal behind; south transept with the plate
tracery of the rose; Montfalcon portal with six receding orders; choir, ambulatory and angle towers.

`sheet-1.jpg`, `sheet-2.jpg`: photo | before | after, 13 viewpoints. They contain third-party photos, so they are
git-ignored; do not publish them. "Before" is the frozen build, so its light is the old one too. Cameras: `views.json`.

## Budgets

| | limit | result |
|---|---|---|
| near model | 120,000 triangles | 118,306 (old overlay: 60,706) |
| far model, beyond 250 m | 12,000 | 11,120 |
| draw calls near (whole heroes layer) | +3 | 13 → 15 |
| draw calls far | +0 | 6 → 3 |
| download | +300 KB | +170 KB textures, −70 KB heroes.json, +34 KB code (gzip, not minified) |
| build in the game | +60 ms | 32 ms in total |
| per frame | none | one distance test, as the other heroes have |
| GPU | – | 3.1/3.8 ms without, 3.7/3.6 ms with the near model (beside the porch): below the noise |
| robot --quick | ≤ 69 spots | 62, 0 stuck, 0 fall-through (shared tree, so other agents' fixes count too) |

Stairs, fountain and terrace parapets: generated geometry compared with HEAD, byte for byte the same.

## Sources

- Survey: swissBUILDINGS3D 2.0 (already in the game).
- Drawings: three brochures of the Canton of Vaud on vd.ch (roofs, belfry, nave and painted portal).
- About 30 photographs, mostly Wikimedia Commons, for comparison only.
- Stone and ornament textures: procedural, `pipeline/heroes/textures.py`, CC0.

## Still wrong

- Sculpture is generic: apostles, voussoir figures and the painted portal's scenes have the right place and size, not the
  real poses. This is what gives it away within about 5 m.
- The Montfalcon window has simple circles, the real one flowing flame-shaped tracery; its glass is plain dark.
- The north-west corner is too smooth: the real blocks are eaten away by up to a hand's depth.
- Shaded sides look browner and darker than in the photos. The albedo is already a neutral grey-brown, so I left the rest
  to the light.
- The far model is smoother than the near one; with a telephoto view the switch at 250 m can be seen.

## Notes for other owners

- Street signs: "Place de la Cathédrale" hangs on the old wall plane and now floats in front of the porch glass (about
  x 111, z −915) and beside the north aisle window.
- Trees: one trunk stands right in front of the belfry seen from the south-west; the photos show open paving there.
- ARCHITECTURE.md §5.6: add building 722 to the hidden buildings.
- Lights: materials with only back faces casting leak sun at inner wall corners; `shadowSide: DoubleSide` fixed it here.
