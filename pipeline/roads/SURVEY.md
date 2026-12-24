# The street survey

Until wave 17 a street was as wide as its map tags said (or a default width), its pavements were 2 m, and its paint followed the
map's lane tags. Set against reality, 60 % of the 80 km of streets were more than 1 m off, most of them too narrow, and only
13 % of the drawn cycle lines and 37 % of the bus lines lay where the aerial photo has them. Now the streets are measured:
`street_survey.json` holds kerbs, pavements and every mark read from the sources below, and `build_roads.py` and `markings.py`
draw it. The map still says where streets run, what they are called, who may drive there, and how the few unmeasured ones look.

## Sources

| source | date | used for |
|---|---|---|
| swissSURFACE3D (swisstopo), classified laser points | 2025 | kerbs (the 3 to 15 cm step), backs of pavements, walls, islands; its intensity shows paint, also under trees and in shade |
| SWISSIMAGE 10 cm (swisstopo) | summer 2023 | paint: place, colour, rhythm; which surfaces are red or cobbled |
| OpenStreetMap | December 2026, and its state of 2023 | centre lines, names, directions, lanes; the difference between the two states tells what was rebuilt |

They disagree where the city has worked since. The newest one wins: map objects edited after spring 2025, then the laser, then the
photo. So a cycle lane painted in 2024 is in the game although the photo has none (Avenue de Montchoisi, Avenue de Béthusy), and
Place de la Gare follows the map of 2026.

The canton's official survey (the plan with every kerb) is not used: it can only be downloaded with an approval.

## What is in `street_survey.json`

`s` is metres along a way of roads.json, `t` metres to its right. Coordinates are local x, z.

| key | content |
|---|---|
| `ways` | way: `[s dm, left cm, right cm, left pavement cm, right pavement cm, …]`, m from the line to the kerb. Pavement 0: none and no kerb; -1: a kerb with grass or a wall behind it |
| `paths` | way: width of a measured footpath |
| `lines` | cycle, bus, centre and lane lines: `[kind, solid, side of its lane, along the way or against, way, xz, [from, to m seen], [from, to, rhythm], …]`; rhythm 0 the usual dashes, 1 solid, 2 dashes of 1 m, 3 nothing painted |
| `zebras` | crossings: `[crossing way or 0, street way, ax, az, bx, bz, width, slant, [cm from a to the middle of each stripe]]` |
| `bars`, `teeth`, `yteeth`, `stops` | stop bars (with the yellow box for bicycles in front), rows of give-way triangles, STOP |
| `arrows`, `signs`, `zones` | lane arrows; bicycle, BUS, TAXI and arrows in yellow; ZONE 30 |
| `zigzags`, `starts`, `halts` | bus stops: zigzag, start of a lane, box |
| `yellow`, `white`, `boxes`, `noparking`, `foot`, `strips` | everything else as single strokes: crossed boxes, no-parking lines with crosses, pedestrian strips, pale bands |
| `bays` | parking bays along a street, stroke by stroke: `[way, 0 white / 1 yellow / 2 blue, width, xz]` |
| `red` | red cycle lanes |
| `islands` | refuges `[way, x, z, ux, uz, width, length]` from the crossing outwards; with an eighth value an island of its own |
| `corners`, `bare`, `unsigned`, `bareCorners` | rounded kerbs at street corners; streets without paint; places where nothing is to be guessed |
| `lanes` | driving lanes set by hand (all others: `street.Lanes`, from kerbs, lines, arrows and bays) |

In `roads.json` a measured way has `e` (its `ways` row), `lc` (`[[lanes against it], [lanes along it]]`, cm to the right, outwards from
the middle) and `bus` (1 where the outermost lane is a bus lane). `render.json` gets `corners`, `islands` and `lips`: where a street
leaves a bridge the ground rises to the deck over 1.5 to 8 m, `[x, z, ux, uz, m left, m right, height, run]`, with a ramp of the same
shape in `bridges.json` (`bridge_fix.end_lips`).

## How it was measured

1. **Kerbs.** Across every street, each metre: the step in the ground points nearest to the default edge, joined to lines that change
   slowly. Median step 10 cm. Of 135 km of drawn kerb 0.65 km has no step in the points, mostly lowered kerbs.
2. **Lines.** The photo unrolled along the street (10 cm, 0.1 m steps); bands lighter or yellower than both sides, 0.1 to 0.3 m wide,
   followed from station to station; the rhythm from folding the brightness by period. The same on the laser's intensity.
3. **Crossings, bars, arrows, signs.** Templates fitted at every candidate, the stripes of a crossing one by one.
4. **By eye.** Every place the fits were unsure of was looked at, photo beside laser beside game. These decisions are in the file; no
   script repeats them. **Do not regenerate the file: correct it.**
5. **Edges hold their paint.** Where paint lay outside the measured edge the edge was moved out to it (96 sides, 1.8 km).
6. **Edges stop at the paving.** Ground points on grass and planting are 10 to 45 % brighter in the laser than the street beside them. Where
   the last metre inside a kerb was as bright as that, or the bare-earth survey had a bank there, the kerb was pulled in (111 places, 1.5 km:
   hedges, gardens, the grass over the old LEB trench on Avenue d'Echallens).

## After a change

Correct `street_survey.json`. The ground, the walls and everything on a street follow its kerbs, so rebuild all of it (about ten minutes;
the raw data each step needs is listed in its folder's README):

```sh
pipeline/rebuild.sh ground && pipeline/rebuild.sh city && npm test      # then `pipeline/rebuild.sh signs` with the game running
```

For paint alone (`lines`, `zebras`, `bars`, `arrows` …) `pipeline/roads/markings.py` is enough, then traffic, docks and props as in
`rebuild.sh`.

## Checks

```sh
.venv/bin/python tools/street-audit.py --list 20            # share of the paint that shows on the photo, and where it does not
.venv/bin/python tools/street-audit.py --at 37,-558 a.png   # one place, with kerbs and paint drawn over the photo
node --test test/streets.test.js                            # shape and place of everything above, needs no raw data
```

The photo tiles are not in the repository (`tools/street-audit.py` says which ones). Result in December 2026, wave 17 in brackets:

| | on the photo | hidden by trees, shade, cars | bare asphalt there in 2023 |
|---|---|---|---|
| crossing stripes | 89 % | 9 % | 2 % |
| stop bars | 90 % | 9 % | 1 % |
| lane lines, dashed | 92 % (41 to 50 %) | 7 % | 1 % (19 to 22 %) |
| cycle lines | 69 % (13 %) | 27 % | 4 % (37 %) |
| bus lines | 78 % (37 %) | 21 % | 1 % (26 %) |

After a new flight of either source: run the audit with the new photo first. What it lists as bare has changed or was wrong.

## Limits

- 45 km of drives, yards and car-park lanes are not measured, nor are tunnels and the bridges of Chemin du Languedoc and Chemin du
  Trabandan: default widths.
- Rue de Genève and Rue de Sébeillon are being rebuilt for the tram, Place de la Gare too: shown as the map has them.
- Where a wall or house is drawn a little too far out, the pavement ends at it: about 500 m are 1 to 2 m too narrow, the longest on
  Avenue d'Ouchy.
- Painted parking bays are measured on eight streets; on the others only those of car parks are drawn (up to 17 km of bay lines are missing).
- Not drawn: triangles and chequered bands at raised crossings, the "30" beside ZONE, words such as ECOLE and place names, cycle tracks
  marked on pavements, pale concrete slabs at bus stops, pavements carried across the mouth of a side street.
