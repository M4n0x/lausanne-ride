# Round 5: grass fixes

Build: `/tmp/fix5-grass`, served on port 4312.
- After shots: `reports/fix-w12/grass/after/`, taken at the inspectors' coordinates (`views.json`).
- Before shots: the inspectors' own w12 images, which came from the round-4 build.

## Fixed

- **flon-w12-04: hedge across tram 5 on Place de l'Europe.**
  - Hedges are now kept off every track as well as every way.
  - Covered: all `rail.json.gz` tracks and platforms, plus the m1, m2 and tram 5 tracks where `metro.json` marks them open air.
  - Each track is treated as 5 m wide, platforms as 4 m. `drop_on_ways` in `pipeline/grass/build_mask.py` narrows a hedge so it clears all of these, or drops it.
  - The two segments at (−269, −754) are gone.
  - New test: "hedges stand clear of rail, metro and tram tracks".
  - Shot: `after/flon-w12-04.png`. The `flon-w12-04-above` view failed: its camera height was wrong, so the shot shows only sky.
- **slopes-w12-19 and gare-w12-26: dark hedge cores.** I kept the trees fixer's edits to `src/world/grass/hedge.js`: the core is smaller (0.8) and lighter, and a darker hedge reads as leafy. Shots: `after/slopes-w12-19.png` and `after/gare-w12-26.png`.

## Changes made in rounds 3–4

- **Junctions:** hedges keep a 1 m berth from drivable lanes and 2 m around way ends.
- **Lawn edges:** blades have a wandering, worn lawn edge (flon-w12-20). With the ground shader's new worn edge, Montbenon now has a soft fringe. Shot: `after/flon-w12-20.png`.

## Data

- 5,476 hedges.
- Mask 387 KB, hedges 47 KB.
- Draw calls unchanged: 3 in the main pass, plus up to 2 hedge shadow casts.

## Not grass

The grass mask has zero density at the first two locations.

- **For terrain (stfrancois-w12-14):** the green strips on Rue Mathurin-Cordier at (607.7, −807.8) have no blades. They are the ground shader tinting the road green from the photo's tree canopy.
- **For terrain or walls (stfrancois-w12-12):** the flat pitch with white lines on Avenue de Béthusy is not drawn by grass.
- **For roads (flon-w12-20):** granite edging along the Montbenon paths.
- **For roads (ouchy-w12-34):** the zigzag lawn borders on Quai de Belgique come from the traced polygon outlines in `areas.bin` and `lawns.json`. The blades follow those outlines.

## Tests

- Grass: 14 of 14 pass.
- `npm test`: 330 of 332 pass. Neither failure is grass:
  - roads "render geometry fits the budget" (triangles 683663)
  - "corridors: no wall crosses a way that runs through the station"
