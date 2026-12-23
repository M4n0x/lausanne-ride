# Buildings, wave 15

Causes 4, 3, 8, 9, 12 and 16 of the triage, plus flon-w13-17 (Casino de Montbenon terrace). Cause 19 (galleries and
passages) was not worked on, except that some passage side walls are now real fronts.

- [before-after-known-spots.jpg](before-after-known-spots.jpg) and
  [before-after-random-streets.jpg](before-after-random-streets.jpg): 33 pairs, each before | after, taken before the colour change.
- [colours-photo-pairs.jpg](colours-photo-pairs.jpg): photo | game, final state.
- [colours-streets.jpg](colours-streets.jpg): old palette | new palette, same light.
- [robot/README.md](robot/README.md): robot rider on the final data.

## What changed

- **Windowless stone (4).** Old stone buildings get windows with stone surrounds. Churches, towers and heroes stay blank.
- **Tall plinths (3).** Where the street falls, the wall below the ground floor gets storeys: basement windows, garage
  and street doors, rusticated stone. Shop panels step down with the street, bay by bay.
- **Roof shards (8).** Loose slabs, shards and eaves drawn across a taller wall are removed or cut.
- **Torn parts (9).** Overlapping wall planes are merged. Walls that a path removed by brushing past them are closed again,
  with a matching collider.
- **Doors (12).** Doors sit in the middle of a bay and that bay's window is left out.
- **Shopfronts (16).** Shops that face no street, or a bank of earth, lose the shopfront and get a normal wall.
  A shop now goes to an outside wall, no longer to a wall hidden inside the block.
- **Colours.** The palette is mostly off-white, grey and pale beige, with single pink, ochre and salmon houses. In the old
  town each real house keeps its own colour and shutters; before, every wall of a block began with the same colour
  (Escaliers du Marche). Windows are dark, with some sky in the upper part.
- **Known houses.** `HOUSE_LOOKS` in `build.py`: the salmon house at Place de la Palud (iron balconies, dark red band) and
  the one at the foot of the Escaliers. The Palud house has no dormers yet.
- **Low structures.** Long low structures without an address or residential use are plain walls with a coping.

## Counts over the whole city

`.venv/bin/python pipeline/buildings/audit.py [mesh dir] [other dir] [--list N]` (new, about 11 s).

| defect | before | after |
|---|---:|---:|
| stone facade without windows (not a hero), m2 / buildings | 52,464 / 12 | 11,499 / 9 |
| facade one can see through, m / buildings | 2,680 / 224 | 209 / 38 |
| strips of torn wall, m / buildings | 7,072 / 473 | 130 / 23 |
| overlapping wall planes / buildings | 227 / 106 | 6 / 6 |
| eaves across a taller wall, m2 / buildings | 1,619 / 153 | 0 |
| floating parts / buildings | 29 / 22 | 18 / 13 |
| loose wall bands / buildings | 10 / 10 | 15 / 14 |
| shop facades that face no street / buildings | 324 / 113 | 115 / 49 |
| low structures with apartment windows | 74 | 55 |
| wall more than one storey below the ground floor, m2 | 149,690 | 159,905 |
| doors (all now in a bay of their own) | 17,166 | 14,893 |

The plinth row measures geometry, which did not shrink: that wall used to be blank and now has storeys drawn on it. Of the
nine buildings still blank, most are churches; the others are a chateau that is a hero and the Thai pavilion.
The 55 low structures left have homes, shops or another use that explains the windows.

## Budgets and checks

| | before | after | limit |
|---|---:|---:|---:|
| triangles | 586,418 | 580,417 | +5 % |
| buildings.bin.gz, bytes | 4,386,676 | 4,437,445 | +5 % |
| draw calls, textures | | no new ones | |
| robot: spots that need work | 69 | 62 | 69 |
| robot: stuck / fall-through | 0 / 0 | 0 / 0 | 0 / 0 |

- The robot caught a mistake of mine: closing the brushed walls had blocked 16 real passages. A wall now stays open where
  a way goes through it. With the shipped colliders on the same tree the robot also gives 62.
- Tests: `npm test` 376 of 376, also in a copy without `data-raw`.
- Real photos: 19 places compared by eye: 5 buildings on the city's heritage pages, 9 streets on Wikimedia Commons and the 5
  colour views. Most from the riding camera; the 5 colour views from the photo's position, 2 from a free camera. The match is
  in type (windows, doors, shops, colour), not in ornament.
- Colour balance, my own measure (log2 of blue over red without sky, leaves and strong colours; 16 street views): midtones
  -0.31 before, -0.24 after, photos -0.27. Sunlit tones -0.27 before, -0.21 after, photos -0.10. Sunlit surfaces are still
  warmer than in photos; that figure includes ground and hero buildings.
- Signs: 3,623 (3,638 before), 225 shops with a real logo. Shops with a sign on their front: 1,721 (1,724 before). Signs sit on
  their shopfronts at Saint-Francois, Rue de Bourg, Place de la Gare and Flon.

## Left over

- One bay in seven of the lower storeys is blank on purpose.
- Loose wall bands went up from 10 to 15 (buildings 800, 2369, 1670, 1407, 1131 and others): small pieces left over by the cuts.
- Still see-through in places: 2651 and 512. Odd corner parts: 2660 and 896. A low arch panel at Rue Saint-Laurent (718).
- Some shops have blank side walls.
- Nine shops lost the sign on their front, among them Chocolatier Blondel, Optique de la Gare and Carnaby, and Beldona lost its
  logo; six others gained one. The signs step drops a shop when no single wall covers its stretch or the wall band is too low.
- Optique de la Gare: that wing shows a door and windows where it had shop arches.
- Shop houses have no balconies, except the known houses.
- Real ornament (balustrades, bossed ground floors of the Saint-Francois banks) is not modelled.

## For other owners

- **Terrain / walls:** stone triangles with green edges and ramps at Chemin de Mornex; humps of ground in front of facades
  behind Place Saint-Francois and Rue de Bourg.
- **Heroes (Ouchy):** both Avenue d'Ouchy houses in `av-ouchy-2` (White Horse and its neighbour) are building 2656, which
  `hero-ouchy` draws, so they are **not done**. White Horse should be white with balconies, window pediments, light blue-grey
  shutters and red shopfronts; the neighbour beige with many small balconies and orange awnings. Building 2656 also has blank
  walls on Rue du Lac.
- **Signs:** let a shopfront span two wall planes (`wall_backed` in `pipeline/signs/build.py`); this may bring back Blondel.
