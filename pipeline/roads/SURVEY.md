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
Place de la Gare is the one exception: it is shown as it was in spring 2020, before the building works (below).

The canton's official survey (the plan with every kerb) is not used: it can only be downloaded with an approval.

## What is in `street_survey.json`

`s` is metres along a way of roads.json, `t` metres to its right. Coordinates are local x, z.

| key | content |
|---|---|
| `ways` | way: `[s dm, left cm, right cm, left pavement cm, right pavement cm, …]`, m from the line to the kerb. Pavement 0: none and no kerb; -1: a kerb with grass or a wall behind it |
| `paths` | way: width of a measured footpath, stair or cycle path, m; or `[width, cm]`: its middle lies that much to the right of the mapped line (`street.move_paths`) |
| `carried` | pavements that run on across the mouth of a side street: `[street, side (1 right, -1 left), from, to dm along it, side street]`; the kerb is lowered there and a flush stone lies at the back |
| `flush` | kerbs without a step in the laser, at junctions: `[street, side, from, to dm]`; the stones lie flush there |
| `lines` | cycle, bus, centre and lane lines: `[kind, solid, side of its lane, along the way or against, way, xz, [from, to m seen], [from, to, rhythm], …]`; rhythm 0 the usual dashes, 1 solid, 2 dashes of 1 m, 3 nothing painted |
| `zebras` | crossings: `[crossing way or 0, street way, ax, az, bx, bz, width, slant, [cm from a to the middle of each stripe]]` |
| `bars`, `teeth`, `yteeth`, `stops` | stop bars (with the yellow box for bicycles in front), rows of give-way triangles, STOP |
| `arrows`, `signs`, `zones` | lane arrows; bicycle, BUS, TAXI and arrows in yellow; ZONE 30, with a seventh value 1 the small one (30 is 1.05 m high) |
| `words` | other painted words, `[text, x, z, dx, dz, m high, m wide, 0 white / 1 yellow, way]`, x, z the middle: 30 by itself, OUCHY, GARE, CENTRE, PARKING, VEVEY, GENEVE … as far as they can be seen |
| `chequers` | edge of a raised crossing: two rows of squares, `[way, x, z, ux, uz, columns, m a square, first]`, u along the band; on the side of (uz, -ux) the squares k with k + first even are white |
| `slabs` | pale concrete under the buses at stops, `[way, left x, z, right x, z, …]` |
| `triangles` | `[way, m long, m wide, x, z, dx, dz, …]`, each by its middle and where it points: white ones up a ramp (0.8 to 1.4 m long), give-way rows not beside a surveyed line (0.55 m) |
| `guides`, `tracks` | broken lines stroke by stroke, `[way, colour, width, ax, az, bx, bz, …]`: through junctions; cycle tracks and waiting boxes on pavements (the way is a path) |
| `zigzags`, `starts`, `halts` | bus stops: zigzag, start of a lane, box. A start: `[way, x, z, ux, uz, side, chevrons]`, and where its three stripes lie in the sun on the photo also `pitch, slant, length across`, m |
| `yellow`, `white`, `boxes`, `noparking`, `foot`, `strips` | everything else as single strokes: crossed boxes, no-parking lines with crosses, pedestrian strips, pale bands |
| `bays` | parking bays along a street, stroke by stroke: `[way, 0 white / 1 yellow / 2 blue, width, xz]`; width 0.13 where a bay lies on the pavement |
| `stalls` | the same bays (cars only, no motorbikes) as places to park, one record per row: `[way, colour, length, width, x, z, heading in degrees, x, z, heading, …]` |
| `red` | red cycle lanes |
| `islands` | refuges `[way, x, z, ux, uz, width, length]` from the crossing outwards; with an eighth value an island of its own |
| `corners`, `bare`, `unsigned`, `bareCorners` | rounded kerbs at street corners; streets without paint; places where nothing is to be guessed |
| `lanes` | driving lanes set by hand (all others: `street.Lanes`, from kerbs, lines, arrows and bays) |

In `roads.json` a measured way has `e` (its `ways` row), `lc` (`[[lanes against it], [lanes along it]]`, cm to the right, outwards from
the middle) and `bus` (1 where the outermost lane is a bus lane). `render.json` gets `corners`, `islands` and `lips`: where a street
leaves a bridge the ground rises to the deck over 1.5 to 8 m, `[x, z, ux, uz, m left, m right, height, run]`, with a ramp of the same
shape in `bridges.json` (`bridge_fix.end_lips`).

The islands in the middle of roundabouts stand in a table of their own, `roundabouts.json` (its fields: `about` in the file). The street
round one ends at the island's outline whatever its stations say (`street.round_island`), `render.json` gets the outline as one closed
kerb (`rings`), wires and lamps keep out of it, and what grows in it is in `pipeline/cover/roundabouts.json`.

## How it was measured

1. **Kerbs.** Across every street, each metre: the step in the ground points nearest to the default edge, joined to lines that change
   slowly. Median step 10 cm. Of 135 km of drawn kerb 0.65 km has no step in the points, mostly lowered kerbs.
2. **Lines.** The photo unrolled along the street (10 cm, 0.1 m steps); bands lighter or yellower than both sides, 0.1 to 0.3 m wide,
   followed from station to station; the rhythm from folding the brightness by period. The same on the laser's intensity.
3. **Crossings, bars, arrows, signs.** Templates fitted at every candidate, the stripes of a crossing one by one.
4. **Parking bays (w19).** Long line and cross strokes searched along both sides of every street, slanted and square rows by a comb of equal
   pitch, rows along the kerb by the gaps between cross strokes; the laser survey has the cars cut out, so the holes say where they stood.
   White bays are closed boxes, blue ones have corners at the ends of a row and 2 m dashes between them. Under cars and trees the rhythm
   carries on between strokes that show: of 17 km of new lines 62 % show on the photo or the laser (a line laid beside them by chance: 19 %);
   the rest lies under cars, in shade or is worn. Rows with fewer than one stroke piece in five
   showing on either source were taken out again.
5. **By eye.** Every place the fits were unsure of was looked at, photo beside laser beside game. These decisions are in the file; no
   script repeats them. **Do not regenerate the file: correct it.**
6. **Edges hold their paint.** Where paint lay outside the measured edge the edge was moved out to it (96 sides, 1.8 km).
7. **Edges stop at the paving.** Ground points on grass and planting are 10 to 45 % brighter in the laser than the street beside them. Where
   the last metre inside a kerb was as bright as that, or the bare-earth survey had a bank there, the kerb was pulled in (111 places, 1.5 km:
   hedges, gardens, the grass over the old LEB trench on Avenue d'Echallens).

### Drives, paths, stairs and mouths (wave 19)

7. **Widths.** Every metre along a way: ground points within 1.5 m along it, in strips of 10 cm across. A strip belongs to the way as long as it is level
   with its middle, as smooth and as bright in the laser, not green on the photo (where that sees the ground) and has ground points at all: a wall, a
   hedge or a house has none. The edges are the lines that fit this best and change slowly. A drive gets both its edges at every metre (`ways`, no kerb); a
   path or a stair its median width (`paths`). Edges stop at houses, walls and trunks as drawn, unless the way was as wide as that before.
   A piece of path shorter than one and a half times its width keeps the default: there the ground beside it is the square it leads to.
   Against 33 places read by eye: median error 0.4 m (default widths 1.4 m), 80 % within 0.7 m.
8. **Mouths.** Across 896 mouths of side streets: the step of the ground points along the main street's kerb line, and the pale line of the kerb stones on the
   photo. About 320 of them, the likeliest, were looked at; at 120 the pavement runs on (`carried`), and the rounded corners that stood there are gone.
9. **Pavements in front of walls.** Where a pavement ended at a drawn wall but level, paved ground goes on in the laser, it was widened to its real end
   (about 510 m); the walls follow at the next `rebuild.sh ground`.

10. **Kerbs that ran into the road.** Of 60 rounded corners whose arc lay in a street, 16 are gone (nothing there on the photo) and 16 have a smaller radius.
   At 1288 kerb ends near a junction the step was measured metre by metre: 2.4 km are flush now, 19 loose pieces without any step are out. Beside that
   build.js `tidyKerbs` cuts what is left over where two kerbs cross, a last piece that turns across the street, and kerbs on a crossing or an island.

11. **Kerbs without a step.** Over the whole map the step was measured again against the laser of 2025: 5 heights on either side of the stones, the mean over 10 m
   of kerb (single points lie 3 to 5 cm off). About 95 % of the kerbs have one. 544 stretches (4.9 km) have none and are `flush` now; 87 stretches (0.8 km) with a
   kerb and a verge behind it (-1) lie level with that verge: 0, no kerb. The Passage des Saugettes has one surface from wall to wall (report 117).

`RESHAPE` in `build_roads.py` corrects a mapped line: `(node, None, x, z)` moves a node, `(node, x, z)` puts a point in after it, `(node, x, z, id)` puts in the
point `id` of another way, so that the two meet there. A node shared by several ways must be moved in each of them.

## What the pavements are made of (wave 19, `pavements.json`, `pavements.py`)

Asphalt nearly everywhere: of the pavements the map gives a surface, 99 %. They used to be drawn as pale slabs. `pavements.py` (8 s, needs the photo and `osm.json`) goes along
both sides of every street: the surface from the map (`footway=sidewalk` beside it, else `sidewalk:<side>:surface`), then from its list `SEEN` (looked up on the photo), else asphalt;
`paved` and `concrete` count as asphalt, which is what the photo shows of the long ones. The photo cannot tell setts from asphalt by brightness (median 0.263 and 0.251), so
nothing is made stone because of its tone. The tone (linear brightness in the sun against the median of the carriageways, 0.235) is cut where it changes for good; places in shade
keep the usual one, 7 % paler than the street. Single footways without a surface in the map (`guess`) are gravel or asphalt by brightness, warmth and the grass beside them:
of the known ones this gets 89 % of the asphalt and 82 % of the gravel right. `build_roads.py` writes those into `roads.json` (`surface`) and the rest into
`render.json` (`pavements`), read by `src/world/roads/pavement.js`. After a change of the kerbs or of `roads.json` ids run it again, then `build_roads.py`.

Paths of their own that the map paves wrongly: `SURFACES` in `build_roads.py` says what lies there, `PATHS` in `pavements.py` how pale it is (both by eye, off the photo).

## After a change

Correct `street_survey.json`. The ground, the walls and everything on a street follow its kerbs, so rebuild all of it (about ten minutes;
the raw data each step needs is listed in its folder's README):

```sh
pipeline/rebuild.sh ground && pipeline/rebuild.sh city && npm test      # then `pipeline/rebuild.sh signs` with the game running
```

For paint alone (`lines`, `zebras`, `bars`, `arrows` …) `pipeline/roads/markings.py` and `node pipeline/roads/paint_ends.mjs` (lines end at the kerb) are enough, then traffic, docks and props as in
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

## Marks found by what is left over (wave 19)

Every light or yellow patch of the photo between the backs of the pavements that no drawn mark covers was listed (about 30 000), joined
to groups and compared with shapes (bicycle, words, triangles, squares, arrows) by normalised correlation; the laser decided whether the
paint was still there in 2025 (brighter than the asphalt beside it). Every accepted place was looked at on a sheet, photo beside drawing.

- **Bicycles.** The earlier fit had put them all 0.24 m too far to the right and 0.12 m too far back. 401 are now where the photo has them,
  the others moved by the same amount. A bicycle looks almost the same turned by a third: its small arrow and the street tell its direction.
- **Bridges.** The photo shows a deck up to 0.9 m beside its place (it is seen at an angle). Paint there keeps to the deck, not to the photo.
- **Lines the photo lacks.** 49 lines and 25 crossings lie on asphalt that was bare in 2023. Nearly all are bright in the laser of 2025, so
  they are newer than the photo. 11 lines (51 m) and one crossing are in neither source and were taken out.
- **Stop bars** are 1.05 m deep (median of 362 that can be read; 5 to 95 %: 0.4 to 1.15), not the 0.5 m of the standard: drawn 1 m.

- **Signs that were missed.** The mean picture of the measured bicycles, BUS, TAXI and arrows, slid along both sides of every cycle and bus lane,
  found 36 more. `stops` may carry `x, z, dx, dz, m high, m wide` of the word STOP: it stands 1.4 to 7 m before its line.
- **Signs nobody saw.** Where trees hide a lane, signs used to be put at a likely distance. The laser is as dark there as bare asphalt (median 1.00
  of the asphalt beside it; 1.07 on measured signs), and street photos showed two of them to be bare. 38 such places are now in `unsigned`.
- **Street photos** (Panoramax, KartaView; for comparison only) of 2024 to 2026 cover the north-east and the old town: of 103 drawn signs
  in view, side, direction and kind agree wherever the sign can be seen. The photo of 2023 is out of date on Avenue Georgette, Avenue du Théâtre and Rue du Tunnel.
- **Marks that are gone.** Every crossing and every arrow of the photo of 2023 was looked up in the laser of 2025. 14 of 647 crossings are no
  brighter than the asphalt (usual 1.10 and more) and are left out, with two rows of give-way teeth, one STOP, URGENCES and one BUS; so are 26 of 338 arrows (Place du Tunnel,
  Avenue Gabriel-de-Rumine, Jules-Gonin, Eglantine, de Béthusy, du Vingt-Quatre-Janvier). Two pairs on Avenue Jules-Gonin are one pair between them now, and four plain
  arrows on Place and Rue du Tunnel became "straight on or right". On bridges the laser has no points, there the photo counts.
  Small teeth and thin yellow words are often as dark as the road in the laser though still painted (seen on street photos): they go only where a second sign agrees.

## Limits

- Not measured, default widths: 5.8 of 63 km of drives, 9.4 of 45 km of footpaths, 1.5 of 6.5 km of trails, 1.8 of 5.6 km of stairs (roofs and arcades over them, or open paved ground on
  both sides), tunnels, cycle paths on the carriageway, and the bridge of Chemin du Languedoc (outside the map, no laser points).
- Rue de Genève and Rue de Sébeillon are being rebuilt for the tram: shown as the map has them.
- Where a house is drawn further out than its ground floor stands (arcades, eaves), the pavement still ends at it: about 640 m, 0.5 to 1.3 m too narrow.
- Parking bays: rows whose paint neither source shows (cars or trees over all of it, about 150 rows) are left out, and so are service ways
  and car parks. Where the 2025 laser and the 2023 photo differ the laser counts. In some 400 bays the measured kerb line runs through the
  paint, in others the street is too narrow, too steep or a footway too near: bays there are drawn but stay empty.
- Not drawn: painted child signs, some hatching in the middle of streets, slabs at the other bus stops, lines of private car parks, the height
  of raised crossings and "keep right" posts (no source shows them).

## Car parks read by hand (`lots.json`, `lots.py`)

The rule that finds bays along streets does not see car parks. `lots.json` has their rows, read off the aerial photo of 2023: `p0`, `p1` the open side, `q0` the back of `p0`, `n` bays, `k` how they are painted
(`box` three sides, `line` a frame, `dots` a mark at each corner, `ticks`, `none`, `comb` no line at the open side, `moto`), `q1` the back at `p1` where the row bends, `share` 0 = no car. `lots.py` lays them into `street_survey.json` (`bays`, `stalls`, `arrows`) in place of what
lay there and may run again at any time; then `markings.py`, `build_traffic.py`, `validate.mjs`. `lots.py --check` lists car parks of 20 places and more without a bay.

Since w19 (task parking) it has nearly every surface car park of the map, about 100 m2 and more by eye, the small ones from their outline. A row read by eye was then snapped to the paint: photo and laser
brightness, both less their surroundings, summed along its strokes, shifted by up to a metre and with one bay more or less. `bare`: neither source shows a line there, the cars stand in rows without paint. `empty`:
bays where the rules leave no place for a car. `share`: that part of the bays, rounded up. **Order:** after `lots.py` first `build_roads.py` (the driving lanes keep clear of the bays), then `markings.py`, `build_traffic.py`, `validate.mjs`.

**Kerbs through bays.** The kerb line ran through 1,370 measured bays. In 443 of them (60 rows of three and more) the laser has no step at that line (under 3 cm) but one of 4 cm and more at the back of the bays: `ways` has the kerb
there now, the pavement behind it as much narrower. Where the step at the back is over 25 cm it is a wall: the kerb stays 0.35 m before the back. Left as they were: rows with a real step at the line (cars half on the pavement), rows covered by cars, one or two bays.

**Kerbs, teeth and bare patches (w19).** `street.behind_teeth` opens the kerb where a row of give-way teeth lies across the mouth of a side street (433 m of pavement became asphalt) and sets it behind the end of a row (88 m); a stretch
under 1.2 m is no mouth. `street.thin` then drops the stations that say nothing. `scraps.json`: 217 bare patches of 1.4 to 10 m2 in the middle of the paving, grey on the photo, with no tree, no lawn and no step over 0.35 m; `build_roads.py`
adds them to the asphalt. Smaller ones are left (triangle budget). `street_paint.once` drops a stroke measured twice. Blue bays with one unbroken line along the kerb, and blue strokes painted through, are in `bays` as on the photo.
The kerb of the Avenue Marc-Dufour at its roundabout (ways 921499177, 160277238) was read off the photo, +-0.5 m; around 110 m along the second it is a guess, trees hide it.
In the game `tidyKerbs` (`src/world/roads/build.js`) keeps one kerb where two were measured, a rounded corner before a straight line, and joins ends up to 3 m apart; `offKerb` (`markings.js`) ends a bay stroke at the kerb.

## Place de la Gare as in spring 2020 (w19, report 125)

The square is a building site; the game shows it as it was before: two roads, the island, a roundabout at each end. `gare_2020.json` has the ways of the OpenStreetMap of
1 September 2019 with their lines set on SWISSIMAGE 2020 (0.1 m), and what is gone of today's: ways, points, the two stops (moved back), the bus routes over them. `older.py` puts
them in the place of today's for every step that reads the map: streets, stops, pavements, traffic, wires, props, people. To show the square of today again, empty `TABLES` there
and take the survey's records of these ways out. Kerbs, crossings, stop bars, teeth, zigzags, bays and lines were read off the same photo at 24 px per metre, +-0.15 m in the sun, about
+-0.3 m in the station's shade. `lanes`: two on each road, the outer one leads into the bus bays; nothing is painted between them. Not measured but set: the yellow lines of the taxi rows where the
station's shade hides them, the parking boxes under cars. On the Avenue de la Gare the centre line runs from today's (x > -231) to that of 2020 within 15 m; the slanted bays north of it are those of 2020.
What stood on the square: `src/world/hero-gare/square.js`, trees in `pipeline/trees/planted.json`, flags in `pipeline/props/places.json`. Test: `test/place-gare.test.js`.

## How pale the asphalt is (wave 20, `tones.py`, `yard_paths.py`, `../cover/relight.py`)

All streets had one grey. In the photo one in ten is paler than 1.4 times the median and one in ten darker than 0.75: old asphalt and new. `tones.py` measures every
street, drive and car park in the sun and writes `public/data/roads/tones.bin.gz`; a street keeps its tone from joint to joint. Paths of gravel had 1.2 times the
carriageways' tone, the photo has 1.7: they take their own from `pavements.py` (`foot`, letters up to `u`), and the usual gravel is as pale as the middle of them.
`relight.py` does the same for the yards (`pipeline/cover/cover.bin.gz`): a fifth of them were too dark, half shades had been counted. A yard nobody can see in the
sun has the tone of its drive, a drive nobody can see that of its yard. `yard_paths.py` finds the stretches where a path is only a line on the map, over a yard that is one
surface from wall to wall in the photo: nothing is drawn there. Order, all by hand and with the photo, about a minute: `pavements.py`, `../cover/relight.py`,
`node pipeline/cover/install.mjs`, `yard_paths.py`, then `build_roads.py`. After a change of a few ways nothing has to be measured again: tones lie on the map, not on ways.
