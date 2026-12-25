# Place de la Riponne (since summer 2025)

Reports 68 and 72. The wooden deck with its tiers and the round stage on the old fountain, the raised second part, the frames, the drum, the table, the paling with its bench, four lamps.

- `plan.js`: all numbers, with what is measured and what is estimated. Node-safe.
- `mesh.js`: one mesh, 4,000 triangles. `index.js`: one draw call within 320 m, none beyond.
- `colliders.js`: deck, stage, raised part, paling and two lamps are solid. Lamps 3 and 4 are not: the mapped path runs within a metre of them.
- The painting on the ground, the gravel and the garden are ground cover: `pipeline/cover/riponne.json`.

Measured on 23 street photos of 30 January 2026 (Panoramax), posed together on lamps, the drain channel, house corners and the laser ground: 0.1-0.3 m at the deck, 0.5 m at paling and bands, about 1 m north of z = -1040.
Estimated (on no photo): the west and south side of the raised part, the paling between z = -1029 and -1015 with the gate before the stair of the underpass, 45 of the 70 circles, the plants.
The game's ground is of 2021 and lies 0.2 m lower than the laser of 2025 there: all heights are lowered by `LOWER`.

## The car park's front (report 72)

`parking.js`: the front under the Place de la Madeleine, 99 m long: white wall and parapet, two open bays for cars (two lanes in, one out) and one more, the shop, closed
timber under the ledge. It takes the place of the walls `riponne-terrasse-s`, of `riponne-terrasse-n` up to there and of the mouth 648051269 (`withFront`, at run
time: the data stay, the ground is cut along them) and is drawn into the concrete of the walls layer: no draw call of its own, seen from afar too.
Measured: line, ledge and terrace on the laser, posts, timber and signs on two photos 45 m away (0.3-0.5 m). Estimated: the hall inside, ramp, ticket posts,
the P on the blue panel, the timber from 92 m on. One cannot ride in. The parapet's underside is 0.3 m lower than on the photos, as the game's terrace is.
