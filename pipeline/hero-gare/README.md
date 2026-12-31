# pipeline/hero-gare

`node pipeline/hero-gare/build.mjs` writes `public/data/hero-gare/gare.json` (≈57 KB). It takes about 2 s.

## Inputs

All inputs are existing repo data; nothing is downloaded.

- `public/data/buildings/buildings.bin.gz` (LOD2 triangles grouped by footprint id, via `lod2ids.mjs`).
- `public/data/rail/rail.json.gz` (platforms; their heights by `src/world/rail/platforms.js`, the same rule that draws them).
- `public/data/roads/roads.json` (ways for the collider corridors).
- The heightfield.

## Steps

1. Fit the station frame from the two largest wall facets (θ = 12.478°). The origin is the west and north wing
   walls.
2. Take the walls of the passenger building from `src/world/hero-gare/station-plan.js` (see below); take the roof of the big hall (`HALL`, laser of 2025); the building west of it has a plan of its own (`annex-plan.js`).
3. Sample the platforms (u, v, width, top). The roofs over them are not in this file: `src/world/hero-gare/yard-plan.js`, see below.
4. Build the colliders: a 0.5 m raster of the ground footprint (rectangles, round bays, outline of the building in the west) minus the open porches (`PORCHES` in the plan), minus the halls (`FREE` in `hall-plan.js`) and minus corridors, plus a notice board in the porch of the eastern pavilion (`fixed`) and what stands in the halls (`SOLID`: the screen in the arch, bakery, bench, bins, lifts, machines).
   - Inside `BLOCKS` (the two halls with their walls) only the places of `FREE` are open, whatever way is mapped there.
   - Ways that cross the footprint get a corridor with half-width ≥ 1.5 m.
   - Ways within 0.6 m of a wall face get a 1.0 m corridor.
   - `interior`: walls, ceiling and doors at both ends, only for ways with building 1.6 m all round them (not for those that
     brush the facade); they end at the halls, which the model draws itself.
   - The raster boundary is then merged into wall runs.
5. `people`: the rooms, the ways through them and the places where somebody stands or sits (`PEOPLE` in `hall-plan.js`), in world metres for `pipeline/people/build.py`.

Run it again after every change of `station-plan.js`, `annex-plan.js` or `hall-plan.js`, then `pipeline/people/obstacles.mjs` and `pipeline/people/build.py`.

Other scripts:

- `views.mjs` writes `reports/hero-gare/views.json`, the camera poses for `tools/shot.mjs`.
- `vite-nohmr.config.mjs` is a dev server on port 5286 without HMR, for stable screenshots while other agents edit.

## The square in front (w19)

`src/world/hero-gare/square.js` draws what stood on the Place de la Gare in spring 2020: the glass roofs of the four stops, the two pavilions, the low walls of the island, two poster columns, the stone
discs of the fountains in both roundabouts and the long roof over the bicycles in the east. Places from SWISSIMAGE 2020, heights by eye from photos. It needs no data file: the ground gives the heights.

## The roofs over the platforms (w30)

`src/world/hero-gare/yard-plan.js` holds all measured rows, `canopy.js` draws them, `colliders.js` makes the posts solid and `index.js` keeps the camera under the steel. Three kinds of roofs stand there:

- **the big hall** over platforms 3 to 8: fourteen lattice arches, 15.45 m apart with one short bay beside the western stairs, between two rows of riveted columns (platforms 3-4 and 7-8; 5-6 is free; over the two ramps a portal of two slim posts), arms out to the eaves, four girders along, white trapezoidal
  sheet below, two strips of glass beside a raised ridge, nine masts of the overhead line. Both ends are open.
- **platform 1**: before the old station two slopes to a gutter on round posts; along the building one slope on 43 green girders, as unevenly spaced as in the photos, without a post; in the east a gable on one row of posts.
- **the islands east of the hall**: gables on posts 12 m apart, boards on joists, two beams along, tubes of light. The last column of the hall carries their first metres on 3-4 and 7-8.

Edges, ridges, gutters and heights are medians of the laser survey of April 2025 (`test/gare-yard.test.js`: near model within 8 cm, far model within 15 cm). What the laser cannot see (posts, arches, girders,
joists, lamps) comes from photos of 2011 to 2021 whose cameras are solved on those edges, on the stairs of the map and on the masts; heights of the arches are good to 0.2 m, posts to about 0.5 m along the platform.
The photos are for comparison only and are not part of the project.

What hangs close under a roof (joists, battens, webs) gets normals that look down: the sun never comes there, but the map of the shadows is too coarse to know it. Thin steel is lit from both sides
(`defines.THIN`, `src/world/sky/chunks.js`).

## The passenger building (w29)

The model is drawn from one plan, `src/world/hero-gare/station-plan.js`: walls, roofs, gutters, round bays, shopfronts, porches and the glass roofs before the front. The same file gives this step the solid
parts, so the walls one sees are the walls one hits. Every number is measured:

- roofs, eaves, domes and front edges in the laser survey of April 2025 (one plane within 4 cm over half a metre; samples in `test/gare-building.test.js`),
- windows, cornices, carving, the clock, signs and what stands in the porches in street photos of 28 February 2020 whose cameras are solved on those walls and roofs; a point counts when the rays of two photos meet.
  The platform side follows photos of 2006 and 2022. The photos are for comparison only and are not part of the project.

It shows the state of spring 2020, like the square in front. Left out on purpose: the rings of the Olympic city over the station's name, the railway's sign and the names of shops (no logo artwork, no brands).

| File | Draws |
| --- | --- |
| `station-plan.js` | the plan, no geometry |
| `yard-plan.js`, `canopy.js` | the roofs over the platforms: plan and steel |
| `roofs.js` | tiles, sheet metal, glass roofs, gutters, coffers under the eaves |
| `fronts.js` | walls and windows, carving, shopfronts, porches with signs, ticket machines, lift and notice boards |
| `marquee.js` | the iron and glass roofs before the front, domes, brackets, lamps |
| `facade.js` | the kit for faces: openings, reveals, pictures on boards |
| `station.js` | the list of tasks for near and far, clock and letters |

### The front towards platform 1, what stands and hangs on the platforms (w30)

`south-plan.js` + `south.js`: the front towards the tracks, over the roof and under it (piers, ways in, doors, windows, posters). `one-plan.js` + `one-things.js`: what stands before that wall and hangs on it.
`quay-plan.js` + `quays.js`, `quay-signs.js`, `quay-things.js`, `quay-pictures.js`: signs, clocks, boards, waiting rooms, benches, bins on platforms 3 to 8. Photos of 2006 to 2022 with solved cameras; near things
to 0.1 m, far ones to 0.3 m. Texts are our own drawings in plain letters, clocks have no red hand, adverts are neutral.

### The building in the west and its terrace (w30)

`annex-plan.js` holds every place and height: two floors under a tiled roof with seventeen dormers, the square tower over the platform, the round turret with its spire, the low wing along the bend of the avenue.
`annex-kit.js` (windows, mouldings, skin of eaves), `annex-roof.js`, `annex-walls.js`, `annex-tower.js`, `annex-wing.js` draw it. Roofs, eaves and walls: laser of 2025; windows, doors, ornament: photos of 1998, 2006,
2016 and 2022. `terrace-plan.js` + `terrace.js`: the terrace on the avenue with rough stones, dark parapet and iron fence; the ground steps with it (`gare-terrasse-ouest` in `pipeline/walls/yards.json`). The hooks in the
front carry the wires of the trolley buses (`HOOKS`; `build.mjs` writes them into gare.json, `pipeline/traffic/build_wires.py` hangs the span wires on them;
across the street they go to masts on the square, behind its retaining wall: `OVER_WALL` there, after a street photo of 2016).

### The old turntable on the square of the museums (w30)

`turntable-plan.js` holds pit, bridge and ring as they lay open in the spring of 2020 (aerial photo, three free photos); `turntable.js`, `turntable-ends.js` and `turntable-kit.js` draw them, `turntablePool()` in
`src/world/shore/layout.js` opens the ground, `_PIT` in `pipeline/terrain/forecourts.py` keeps its rim level. The survey has a hall of the building years over it (2838) and a hut (2839): both are in `IDS` and not drawn.

`pieces.js` lists the building steps of all houses of the group: the layer and the checks against the survey (`tools/leftovers.mjs`, `tools/drawn-roofs.mjs`) build the same. A new house belongs there.

### Inside: the great hall and the hall of the eastern pavilion

One rides in through the wide arch, through the hall and out to platform 1. `src/world/hero-gare/hall-plan.js` holds the plan: walls, arch, shops, doors, what stands on the floor, where one may walk. It is measured
in six photos (2011, 2012, 28 February 2020) whose cameras are solved on windows, arch and doors; the planes of the windows come from the laser. Drawn near only.

| File | Draws |
| --- | --- |
| `hall-plan.js` | the plan, no geometry |
| `hall.js` | the great hall: floor, two rows of shops, walls, windows, clock, coffered ceiling, chandelier, things on the floor |
| `hall-c.js` | the hall of the eastern pavilion |
| `hall-carving.js` | baskets of flowers, bands, rosettes, the clock with its two figures: a small picture of heights and shades, laid on curved patches |
| `hall-pictures.js` | lit things: shop windows, departures, screens, signs |
| `hall-light.js` | the light on every corner: windows, lamps and shops as sources |
| `platform-plan.js` | the asphalt between platform 1 and the walls, the slopes in the doors |

- **Light.** The town's light map finds no light under a roof, so the layer names its `rooms` (ring, light, ceiling; `src/world/sky/rooms.js`): in there rider and people get the light of a room, and the picture is
  exposed for the walls. `hall-light.js` divides that light out of its own colours again. Its tables `OWN` were measured with white plates in the hall; measure again when `SIDE`, `UP` or the rooms change.
- **Left out or changed on purpose.** Names of shops; the two crouching figures beside the clock wear long cloaks here.
- **Assumed.** The height of the chandelier (± 0.8 m), the shop windows' contents, everything behind the lifts.
- `test/flicker.js` finds faces of different colours that lie in one plane, one over the other, where one sees them; they would flicker.
