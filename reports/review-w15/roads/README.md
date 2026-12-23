# Wave 15: roads

Not committed. Sheets (before / after, riding camera, 18 places):
[patches](sheet-1-patches.jpg), [stairs and banks](sheet-2-stairs-banks.jpg), [tram and trenches](sheet-3-tram-trenches.jpg).

## Numbers

| | before | after | target |
|---|---|---|---|
| Ground over the road, > 4 cm | 13,846 m² | **177 m²** | < 300 |
| Ground over the road, > 8 cm | 2,825 m² | **35 m²** | < 50 |
| Road triangles | 673,107 | **614,228** | ≤ 690,000 |
| Road build step in the browser, median of 5 loads, two pairs | 537 / 491 ms | 693 / 616 ms (**+29 / +25 %**) | ≤ +10 %: **missed** |
| Road layer in total (same loads) | 732 / 681 ms | 899 / 789 ms (**+23 / +16 %**) | |
| `npm test` | | 376 of 376 | green |
| Robot, actionable spots | 61 | 62 (0 stuck, 0 fall-through) | ≤ 69 |

- After, by surface (> 4 cm / > 8 cm): asphalt 80 / 25, sidewalks 95 / 10, pavers 2 / 0, slabs 0 / 0 m². Most of what is left is inside tunnel mouths, where the ground is cut away anyway.
- Build time: about 125 to 155 ms more. An earlier, noisier measurement gave about +12 %; the table replaces it. The largest single cost is the search for ground above the road (`worst` in `drape.js`), which is the fix itself; the rest is spread out. I found no cheap saving. A real one would be to fit the ribbons in the pipeline and ship the result.
- No meshes or materials were added; draw calls were not measured.
- The robot ran before the last two edits (asphalt tone, tram rail height). Neither touches physics or data.
- Re-measure: `drape.mjs` (ground over road), `bench-build.mjs` (build time in Node). Robot output: [robot/](robot/README.md).

## What changed

1. **Ground through the asphalt.** `src/world/roads/drape.js` (new) fits every ribbon, disc and area to the terrain triangles, adds points only where needed, and cuts the surface where it would lie inside a bank. `pipeline/roads/fit_areas.mjs` (new) does the same for the polygons in `areas.bin.gz` (1,055 to 473 kB). A test holds the limits.
2. **Rue de Genève.** The pale tram slab is gone where the tram runs in the street. The rails were buried under the asphalt there, so I raised them; this goes a little beyond "only the slab" in `metro/structures.js`.
3. **Footways into buildings, water and roofs.** 12 ways are cut or shortened (`CUTS` in `build_roads.py`). `exclude-ways.json` did not need a change.
4. **Street surfaces.** Cobbled streets such as Rue Marterey are no longer covered by the widened carriageway.
5. **Stairs and setts.** Flights start at the edge of the path they meet. Setts no longer climb steep banks.
6. **Markings.** Zebra bars stop at kerbs, gutters and islands.
7. **Trenches.** They follow the street, stay in one half of the carriageway, end before the way ends and lie under the paint. Looked at in sun and in shade.

## Still wrong

- Rue de l'Église-Anglaise (-235,-57): a small sliver of driveway paving between two asphalt streets.
- Chemin des Épinettes: the sideways flight (204638055) stops at the path but still looks odd.
- Setts next to steep banks end in a ragged edge, e.g. Rue Pierre-Viret (14,-934).
- Tram rails fade out beyond about 20 m in places: the metro material lacks the camera pull the roads have.
- Park stairs that hover are better at their ends only.
- Allée des Bacounis (-560,850): not a cheap fix; the terrain's hard-ground tone meets the road's tone.
- Robot water spots remain at quay ways 32851947, 338980343, 345037916, 24838233.
- Not fixed: Vuachère channel wall (ouchy-25), doubled railing stub (slopes-27), slab texture that looks like cracks (gare-25).
- Rue du Petit-Chêne stays asphalt where OSM says asphalt (25422183).

## Not checked

Phones and other browsers; a CI-style run without `data-raw`; Pont Chauderon pavement; triage places not on the sheets (e.g. gare p053, p131, p158; the Vuachère stairs in the final light).

## Notes for other owners

- **Buildings:** passages closed at buildings 492 (1349519258, 1349519256), 901 (871158718), 2758 (1178132385), 679 (1492555154), 741 (25869269) and Passage de l'Hôtel de Ville (44386781); roof railing missing at building 1012 (344989690).
- **Walls:** parapet along Esplanade du Château (126611373).
- **Metro:** M1 railings across ways 103040963, 584711580, 584711583, 411343384, 881900865, 194171102; camera pull for rails in the street.
- **Hero gare:** 1006309927. **Trees:** bush on the Épinettes path. **Props / traffic:** cars parked on the Montbenon lawn.
- **Terrain:** hard-ground tone against `TARGET[0]` in `roads/index.js`.

## To run again (main agent)

`roads.json`, `render.json` and `areas.bin.gz` changed; `bridges.json` did not. A fresh full run reproduced all four byte for byte. I did not re-run anything that reads them:

1. If terrain or walls are baked again: `pipeline/roads/build_roads.py` first (it runs `fit_areas.mjs`).
2. Traffic (`build_traffic.py`, `build_wires.py`), people, props, docks.
3. Grass mask (`grass/build_mask.py`), trees, signs.
4. Check whether these need it: buildings and shopfronts, landmarks, metro, rail, walls, terrain corridors.
