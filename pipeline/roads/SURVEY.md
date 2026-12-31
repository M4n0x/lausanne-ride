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
| street photos from a car roof, cameras fitted to the laser | October 2024, a few January 2026 | paint of the streets between the Avenue de Rumine, Bugnon, Tunnel and the Avenue du Léman (5.2 km): what is new since the aerial photo, what lay under trees |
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
| `astride` | `[street, side (1 right, -1 left), from, to in dm along it]`: the bays there lie across the kerb or behind it, cars stand with two or with all four wheels on the pavement; people walk behind them (`street.fit_sidewalks`) |
| `steep` | `[x, z, cross slope %, slope along %]` of bays on a steep yard or street, off the laser: a car may stand that steep there (`placement-env.mjs`) |
| `beside` | `[street, side (1 right, -1 left), from, to in dm along it]`: motorbikes stand on the pavement there (`moto_rows.json`); people walk past them on the side with more room (`street.fit_sidewalks`) |
| `paths` | way: width of a measured footpath, stair or cycle path, m; or `[width, cm]`: its middle lies that much to the right of the mapped line (`street.move_paths`) |
| `carried` | pavements that run on across the mouth of a side street: `[street, side (1 right, -1 left), from, to dm along it, side street]`; the kerb is lowered there and a flush stone lies at the back |
| `flush` | kerbs without a step in the laser, at junctions: `[street, side, from, to dm]`; the stones lie flush there |
| `lines` | cycle (`cycle`: on the side of the traffic, `cycle2`: along the parked cars or the kerb), bus, centre and lane lines: `[kind, solid, side of its lane, along the way or against, way, xz, [from, to m seen], [from, to, rhythm], …]`; rhythm 0 the usual dashes, 1 solid, 2 dashes of 1 m, 3 nothing painted |
| `zebras` | crossings: `[crossing way or 0, street way, ax, az, bx, bz, width, slant, [cm from a to the middle of each stripe]]` |
| `bars`, `teeth`, `yteeth`, `stops` | stop bars (with the yellow box for bicycles in front), rows of give-way triangles, STOP |
| `arrows`, `signs`, `zones` | lane arrows; bicycle (`bike` with a small arrow after it, whose seventh value says where it points: `L`, `R`, `SL`, `SR`, `LR`, none straight on; `bike0` without one), BUS and TAXI (whose seventh and eighth value say how high and wide they are, where not of the usual size) and arrows in yellow; ZONE 30 by the middle between number and word, with a seventh value 1 the small one |
| `words` | other painted words, `[text, x, z, dx, dz, m high, m wide, 0 white / 1 yellow, way]`, x, z the middle: 30 by itself, OUCHY, GARE, CENTRE, PARKING, VEVEY, GENEVE … as far as they can be seen; `^` is the P under a roof at the way into a car park; `children` the warning triangle after the word ECOLE |
| `stripes` | bars across a lane, `[way, colour (3 red), width, ax, az, bx, bz]`: before the school in the Chemin des Croix-Rouges |
| `chequers` | edge of a raised crossing: two rows of squares, `[way, x, z, ux, uz, columns, m a square, first]`, u along the band; on the side of (uz, -ux) the squares k with k + first even are white |
| `slabs` | pale concrete under the buses at stops, `[way, left x, z, right x, z, …]` |
| `triangles` | `[way, m long, m wide, x, z, dx, dz, …]`, each by its middle and where it points: white ones up a ramp (0.8 to 1.4 m long), give-way rows not beside a surveyed line (0.55 m) |
| `guides`, `tracks` | broken lines stroke by stroke, `[way, colour, width, ax, az, bx, bz, …]`: through junctions; cycle tracks and waiting boxes on pavements (the way is a path) |
| `zigzags`, `starts`, `halts` | bus stops: zigzag, start of a lane, box. A start: `[way, x, z, ux, uz, side, chevrons]`, and where its three stripes lie in the sun on the photo also `pitch, slant, length across`, m |
| `foot` | `[street, side, line, m along it of each slanted stroke, slant, reach]`: the yellow line of a walking strip painted on the roadway where a street has no pavement. The mapped sidewalk lies on it and is not drawn as a surface (`street.on_strips`) |
| `yellow`, `white`, `boxes`, `noparking`, `strips` | everything else as single strokes: crossed boxes, no-parking lines with crosses, pedestrian strips, pale bands |
| `bays` | parking bays along a street, stroke by stroke: `[way, 0 white / 1 yellow / 2 blue, width, xz]`; width 0.13 where a bay lies on the pavement |
| `stalls` | the same bays (cars only, no motorbikes) as places to park, one record per row: `[way, colour, length, width, x, z, heading in degrees, x, z, heading, …]` |
| `charging` | green bays where electric cars are charged: `[way, ax, az, bx, bz, cx, cz, dx, dz]`, a and b the corners on the lane's side from the left as one looks from the lane, c and d those at the kerb |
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

The small roundabouts (`domes` in the same table, w19) have no island: a low dome with a ring of white paint or setts, which long buses may drive over. Height by the laser of 2025 (7 to 17 cm), rings and
tones by the photo. Their outer circles, the splitter islands of paint and the rows of give-way triangles are `white` and `triangles` here: read off the photo unrolled round the middle (dashes of 0.6 m, every
1.0 m), the kerbs round them off the laser. Known gaps: at the Rue Pierre-Viret the photo sees the circle only between the trees; the sixth, at the Rue de Genève under Chauderon, went for the tram.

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
12. **No pavement on a verge (w20, report 148).** Where a hedge or a strip of lawn begins right behind the kerb, the first survey had taken its edging stone for the end of a
   pavement. Every drawn pavement was laid over the laser (height over the ground) and the photo (how green): 950 m in 65 stretches lay on grass or in a hedge. 26 of them are
   now `-1`, six pavements narrower; the rest are crowns, shade or too short to tell. The Avenue du Tribunal-Federal was read anew: its north kerb had been up to 2.7 m too far
   out, on the south side a strip of lawn lies between kerb and path (`../cover/tribunal.json`). Test: "no pavement on grass and hedges" in `test/streets.test.js`.
13. **Kerb behind the parked cars (w20).** Where cars stood on a pavement, the first survey took the hedge or bed behind them for the kerb: 1 to 4 m too far out on 100 m of the Avenue de l'Élysée and 16 m of the Avenue des Alpes. The photo alone
   does not show it (one dark surface), the laser does: averaged along 10 to 20 m of street the ground rises by 5 cm right behind the gutter, and by 20 to 40 cm at the bed. At 83 % of all measured kerb places there is such a step where the survey has the kerb;
   about 1.5 of 92 km have it elsewhere. A mapped sidewalk that lies on a hedge is the best hint: either the kerb is wrong, or there is only a walking strip painted on the roadway (`foot`).
14. **Drives across a surface of one piece (w20).** `DRIVES` in `yard_paths.py`: from there to there nothing is drawn of the drive, the ground of `pipeline/cover` lies there (the terrace of the Tribunal fédéral). Measured pavements are drawn beside streets of setts too,
   but no kerb stone at the foot of a wall (`-1`): those lanes are level from house to house.
15. **South of the station, street by street (w19).** Every kerb between z = -620 and the lake where the laser saw a step elsewhere, and every mapped pavement the survey lacked, was looked at
   on the photo and in the height profile: 272 m of kerb moved (median 1.6 m), 484 m of pavement added. About 80 of 99 suspects were right as they stood: a step smeared over 0.8 m, a wall or a bed behind
   the pavement. Avenue du Léman: 24 blue bays across the kerb. Kerbs that stopped at full height in the asphalt: seven turn in an arc, two run on across the mouth, 30 are lowered over their last 2 m
   (`flush`; at about a third of these the photo is in the shade, and it is a guess that the stone really ends). Not settled: Chemin Eugène-Grasset s 10 to 108 right (houses lean over it). Test: `test/kerbs-south.test.js`.
16. **Streets north of the Rue Caroline (w20).** Where the laser of 2025 shows the kerb elsewhere, or a mapped pavement had none in the survey, the street was looked at again and corrected where laser or photo are clear: 1.3 km of kerb moved by 1.3 m on average
   (Avenue Pierre-Decker up to 4 m), 1.5 km of pavement new, 0.4 km gone. The Rue de Genève was rebuilt for the tram (line 5, in service since December 2026): the photo of 2023 is no source there. Its kerbs come from the laser of 2025
   and the mapped pavements; the default pavements that lay on the tracks are gone. Tests: "ten places of the north" in `test/kerbs.test.js`.
17. **A kerb that stops in the open road (w20)** goes down to the road over its last 0.9 m, as at a drive (`tips` in `tidyKerbs`, `runHeight`). Only where there is carriageway beyond its end and on both sides: let down at every free end
   the mesh would pass its limit of triangles. A record is still needed where the kerb does not end in reality (`carried`, or rows of `ways`).
18. **After street photos (w19).** 1503 photos of October 2024 were laid flat (25 px a metre, 3 to 14 m before the camera) and joined to strips along 36 stretches of street, with the marks as drawn over them;
   5.2 km of street are seen over half their width or more. New since 2023: the bus lane on the Avenue de Rumine before the Rue Belle-Fontaine, one lane and a cycle lane at the foot of the Rue Belle-Fontaine where there were
   two lanes, blue bays that are white now (Montagibert, Beaumont, Dôle). The rest had been under trees. A photo lies up to 0.5 m off, some 2 to 3 m: where the aerial photo shows the same mark its place comes from there, else from
   the known marks on the same photo (new marks: about 0.3 m across the street, up to 1 m along it). A mark counts as gone only where the photos show bare asphalt in good light. Not corrected: where the dashes of a broken line begin (0.5 to 2 m off
   in many places). Test: `test/street-survey.test.js`.
19. **Edges at hedges (w20, `hedge_edges.py`, `hedge_edges.json`).** The laser of 2025 saw hedges standing on 17.7 km of what was drawn as street or pavement (counted on cells of 0.5 m, which begin some 0.35 m before the
   leaves). The script goes across every street metre by metre, from its open middle outwards, in the points themselves (strips of 10 cm), and finds where dense growth of 0.5 to 4.2 m begins. **How far a hedge hangs over:** where the ground
   points show a clear step right at a hedge (221 street sides), it stands 0.25 m behind the front of the leaves (half of them 0.05 to 0.4, eight in ten -0.05 to 0.65). An edge more than 0.5 m behind the front moves to 0.25 m behind it,
   or on to the step where there is one: the pavement gets narrower; where less than 0.6 m of it would be left the kerb moves and has a hedge behind it (-1). Edges move inwards only, never inside paint, and no street gets narrower
   than 2.6 m. Moved: 10.5 km of outer edges (median 0.48 m; 5.0 km by more than 0.5 m, 1.8 km by more than 1 m, 0.6 km by more than 2 m), 4.1 km of them the kerb itself.
   Looked at on the photo beside the laser: every stretch that moves by more than 1 m, and 60 of the others drawn by lot (about 5 of these looked wrong: a tree, planters, a building site; the rule for lone growth came from them).
   **Left as they are:** boughs with the paving in the light under them; growth under 8 m long and more than 1 m inside the edge, or up to 16 m long with the ground in full light (street trees, tubs: 2.6 km); a measured kerb with a clear step
   under a hedge less than 1 m deep (0.7 km); the places in `hedge_edges.json`. Not sure: short real hedges among the lone growth, and streets where the photo is in the shade and only the laser speaks (Chemin des Fleurettes, Chemin de Passerose).
   Footpaths: 5,200 m2 of growth hang over them, two thirds with the ground in the light below, most of it along less than a third of the path. One is walked on under such shrubs, and a path has one width: only three clear ones were
   corrected. By hand: the right edge of the Chemin de Pierraz-Portay, s 3 to 17, was 1.2 m too near. The left edge of the drive 46785012 at s 23.5 went in by 5 cm, up to the garden wall that is drawn there again. After a new flight: `../trees/rasters.py`, `build_roads.py`, then the script without `--put`, the big ones on a sheet, then `--put` once. Afterwards
   `build_roads.py`, `node ../trees/drawn.mjs`, `../trees/measure_bushes.py` (it leaves out what stands on drawn carriageways, so those hedges come back only now) and `../trees/audit.py` with `cells.json`. Test: `test/hedge-edges.test.js`.
20. **Hedges that still gave way (w20t, `path_bends.json`, `street.bend_paths`).** `hedge_edges.py` now also moves an edge that is 0.3 m behind the front (before: 0.5 m), a real kerb under a hedge, and the edge at the end of a
   hedge that goes on behind it. **Footpaths** of the map ran through hedges and shrubs for some 360 m on 49 ways: for each the nearest line at most 4 m aside that is clear of growth, houses, walls and carriageways was looked for
   (steps of 0.5 m along, 0.1 m across), and the bends that take at least 1 m of path out of the growth were kept: 63 on 58 ways. The 72 largest were looked at on the photo of 2023; left out: unclear ones, bends that would end on a carriageway or run into a wall, and those
   by the lake. Six follow the pavement on the other side of the hedge, by hand. `bend_paths` lays them in after `off_walls`; points shared with other paths go along, points on a road stay. `measure_bushes.py` leaves 0.25 m free along drawn
   ways (before: 0.35): the edges are right now, and thin hedges were lost in it; with less, shrubs grow over the edges again. `audit.py` draws no round end on a way: a car park's aisle took the hedge behind it along. Growth over 0.8 m high in
   drawn ways, patches of 4 m2 and more: 1,448 m2 on 205 places (before: 1,858 m2 on 253), most of the rest the edge of a cell or boughs with the way in the light below. Streets where two cars just pass keep their width (`hedge_edges.json`).
   Test: `test/hedges-stand.test.js`.

21. **Paint and kerbs of 2025 (w20x).** The brightness of the laser's ground points shows paint also under trees, and two years later than the photo. The stencils (below) were looked for in it along all streets: the 30s and 20s stand as `words` with
   their own size now (56 entries before, 193 now), 58 lane arrows, eight yellow ones and five BUS are new, and every sign it could see moved to where the laser has it. **Kerbs** were traced the same way, by the step in the points across the
   street: on 127 streets 1.9 km of kerb line moved, by 0.66 m in the middle of the list, 0.9 km of kerb is new and 0.15 km gone. Not done: some 2.3 km (176 stretches) where the laser has a kerb and the survey none. `scraps.json` (below)
   was made anew with these kerbs. Tests: `test/kerbs-2025.test.js` (18 places measured apart from the tracing), "no lane arrow and no painted word lies across a kerb" in `test/kerbs.test.js`.
22. **Bridges (w20x).** The rows of all road bridges were measured again: the pavements of a bridge are raised like those of a street, with a kerb. Pavements mapped as bridges of their own on the same deck are one deck with the street (`ONE_DECK` in
   `build_roads.py`: Avenue Juste-Olivier crossed the railway as three bridges side by side), walls and girders that stand on a deck are in `DECK_BEAMS`, railings where the style would give it stone in `DECK_RAIL`. The pavement of the
   Passerelle du Grand-Pont begins behind the one of the street. Tests: `test/bridge-walks.test.js`, `test/bessieres.test.js`.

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
Islands stand in the table by their place, `"x,z"`; after new ones `pavements.py --islands` measures these alone (one without a code has the usual tone). Rounded corners are not in it: `build_roads.py` gives each
what the pavement beside it has (w20x: both were lists in the order of the survey; a corner or an island put in later gave all after it the code of a neighbour, 17 corners another surface and 249 another tone).

Paths of their own that the map paves wrongly: `SURFACES` in `build_roads.py` says what lies there, `PATHS` in `pavements.py` how pale it is (both by eye, off the photo).

## After a change

Correct `street_survey.json`. The ground, the walls and everything on a street follow its kerbs, so rebuild all of it (about ten minutes;
the raw data each step needs is listed in its folder's README):

```sh
pipeline/rebuild.sh ground && pipeline/rebuild.sh city && npm test      # then `pipeline/rebuild.sh signs` with the game running
```

For paint alone (`lines`, `zebras`, `bars`, `arrows` …) `pipeline/roads/markings.py` and `node pipeline/roads/paint_ends.mjs` (lines end at the kerb) are enough, then traffic, docks and props as in
`rebuild.sh`.

The yellow middle line of the cycle path on the north side of the Quai d'Ouchy (`tracks`, path 465134887, 83 strokes over 520 m, w22): the aerial photo shows it between the crowns and the laser of 2025 under them, both
with the same rhythm of 5.95 m (3 m of paint). Seven strokes are left out where the photo shows bare asphalt in the sun.
On the south side (path 339396707, 131 strokes and five bicycles, w22) the yellow line parts the cycle path at the kerb from the walking path: strokes of 1.4 m every 2.9 m, 1.55 m behind the kerb, only in the
gaps between the islands of grass (`../trees/pits.mjs`). Photos of September 2023 laid flat show line, rhythm and bicycles; where in a gap the strokes begin is known to a metre at best, so they stand in its middle.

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
- Rue de Genève and Rue de Sébeillon were rebuilt for the tram: shown as the map has them, except at its stops (w19, photographs of December 2026): at Port-Franc the street (way 550836252) is as wide as the pit between
  the platforms, at EPSIC both lanes keep 6 to 6.7 m from the middle of the tracks (ways 1485120225, 545518349) or the platforms would stand in them; the northern one has its yellow cycle line and the crossing at the eastern end.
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

**Places the first survey missed (w20, `test/parking-places.test.js`).** 1,697 places more (4,524 before), one gone (Avenue d'Ouchy, on a crossing newer than the photo). Each has two witnesses:
- *Painted bays without a place* (179): between two neighbouring strokes 2 to 3.5 m apart (nose in) or 4.3 to 7.2 m (along the kerb); five rows by hand where only corners and dashes show. The lines still without a place are listed with their reason in the test, most are boxes for bicycles and motorbikes.
- *Rows along the kerb* (1,432) and *beside the street, in courts* (86): bodies as high as a car (0.5 to 2.8 m) in the laser of 2025, and a car on the photo of 2023 in the same rectangle. The photo was read by a linear model of
  brightness edges and colours, learnt from the recorded places (tried on the half of the map it had not seen: above its line lie 77 % of the recorded places and 6 % of lanes, pavements, lawns and roofs), then nearly every place was looked at on
  the photo with the laser's outline over it. A second pass went along every kerb with both sources at once: cars close to a wall or a hedge had melted into it in the laser. By chance the two agree seldom: 2 % of all spots in the middle of a lane
  look like a car on the photo.
- *Rows under trees:* heading, pitch and phase fitted to the laser's bodies. Rue Saint-Martin (cars show between the crowns on the photo), Rue Mathurin-Cordier and Rue Edouard-Payot (street photos of October 2024).
Where nobody sees a line there is a place and no paint: `stalls` without `bays`, the size of a car (5 x 1.95 m along the kerb, 4.9 x 2.4 m nose in), so where one stands there is known to about half a metre and how many fit is a guess.
33 rows got their paint from the photo (126 strokes, mostly yellow). No kerb was moved for these places. Left out: the tram works, bus stops, crossings, cycle lanes, streets with lanes set by hand, single cars more than 1.75 m inside the kerb, and lone cars seen poorly where they would leave a two-way street one lane.
Not settled: rows under trees that only the laser sees, and walls or hedges as high as a car that the first list took for rows (Rue du Midi, Avenue Alexandre-Vinet).

**Refuges and motorbike parks the first survey missed (w20).** Of 34 crossings with an island on the map and none in the game 18 have one on the laser of 2025 (7 to 26 cm over the street's own
plane, fitted to the lowest points within 7 m; the photo of 2023 gives outline and width): these are in `islands`, and with them the other half of seven crossings (bars off the photo, or off the laser's brightness every 0.2 m
along the crossing). The rest are flat: crossings ground off or painted anew since (Avenue Dapples, Avenue Maria-Belgia, Avenue de Montchoisi, Avenue d'Ouchy at (-108, -93)), pale paving level with the street (Avenue Vinet at
(-411, -1376)), or no crossing at all by now. At the Avenue du Mont-d'Or the survey had taken the island for a pavement; its northern side is street now, and the lanes pass it left and right.
Motorbikes: `source` 1 rows, each place read off the photo along the row; the long row at the Rue du Grand-Chêne has a box every 1.26 m, slanted by 42 degrees. Where they stood on the line of a
sidewalk the sidewalk gives way (`beside`). Not entered: places of the map that neither photo nor laser shows.

**Kerbs through bays.** The kerb line ran through 1,370 measured bays. In 443 of them (60 rows of three and more) the laser has no step at that line (under 3 cm) but one of 4 cm and more at the back of the bays: `ways` has the kerb
there now, the pavement behind it as much narrower. Where the step at the back is over 25 cm it is a wall: the kerb stays 0.35 m before the back. Left as they were: rows with a real step at the line (cars half on the pavement), rows covered by cars, one or two bays.

**Kerbs behind cars that stand nose in (w20x, `test/empty-bays.test.js`).** Where cars stand square or slanting to the street on its own level the kerb runs behind them. 35 rows (139 bays) with a drawn kerb had it before their
wheels. The laser of 2025 has the step behind the cars for 57 of these bays and before them for 14; the rows were then looked at on the photo of 2023. Moved behind the cars: Chemin de Préville, Rue du Liseron, Avenue Louis-Ruchonnet,
Chemin de Couvaloup. No step at all: Avenue Fantaisie, Avenue Sainte-Luce, and the stones of the Avenue de Solange lie flush. Right as they were: Mont-Paisible, Avenue de la Gare, Pierraz-Portay, Toises, Levant. Unclear, left: Avenue
Édouard-Dapples (550416888), Rue Dr-César-Roux, Sévelin.

**Kerbs, teeth and bare patches (w19).** `street.behind_teeth` opens the kerb where a row of give-way teeth lies across the mouth of a side street (433 m of pavement became asphalt) and sets it behind the end of a row (88 m); a stretch
under 1.2 m is no mouth. `street.thin` then drops the stations that say nothing. `scraps.json`: 221 bare patches of 1.4 to 10 m2 in the middle of the paving, grey on the photo, with no tree, no lawn and no step over 0.35 m; `build_roads.py`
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

## Bays a car can use (w20u)

1,064 of the 6,182 measured bays could take no car. What stood in the way, and what was wrong:

- **Kerb.** 1,150 bays lay 3 to 80 cm over it: in the photo a roof leans outwards, away from the middle of the picture. The hole a parked car leaves in the laser points ends at the kerb
  (median 0 cm), and the kerb itself is right within 10 cm. They moved in. From about 0.9 m on the hole lies on the pavement too: cars stand there, 48 rows more in `astride`.
- **Pavement.** Where cars stand on a strip raised by 5 cm the survey had taken that strip for the whole pavement. The paving goes on behind it (Avenue Édouard-Dapples, Rue du Bugnon, Rue
  Dr-César-Roux, Avenue de la Sallaz, 620 m): 4.1 m, no more than the laser shows level.
- **Cycle lanes.** Half of the lanes were kept free on the wrong side of their line, in the road (`paintedKeepOut` took the line's direction for the street's); eight lines were the ones along the
  parked cars (`cycle2`). A lane ends where the bays begin, if that is less than 1.5 m.
- **Walking lines and traffic lanes** were drawn with fewer points than the clearance beside a parked car allows: 5 cm and 1.5 cm there.
- **Trunks, lamps, signs, fences** in a bay stand beside it. A bay within 0.2 m of a wall, a trunk or a hedge gave way itself: the photo is no more exact than that.

About 510 stay empty: narrow streets where the kerb, a lane and the bay do not fit together by a few centimetres, corners, walking lines on pavements under 1.2 m, yards that are steeper in the
2 m grid of the ground than in reality, railings on walls. Tests: `test/empty-bays.test.js`, `test/streets.test.js`.

## Charging bays (w20x, `charging`, `test/charging-bays.test.js`)

The city paints the bays where electric cars are charged green, with a yellow car and its plug. Which streets have some: the federal list of charging stations (Swiss Federal Office of Energy, data.geo.admin.ch, read in December
2026), without garages, car parks and private yards: twelve places, 37 bays. How sure they are:

- **Seen** (10 bays): Rue de l'Industrie 9 on street photos of October 2024 laid flat, with the two islands between the bays, their dark posts with white bands, the charging post with its cabinet on one and the second charger, a broad dark box, on the other; Avenue d'Ouchy 60, Avenue
  Louis-Ruchonnet 57 and Rue Saint-Martin 6 on the aerial photo of 2023.
- **From the list alone** (27 bays): Avenue des Acacias 16, Avenue du Mont-d'Or 9, Avenue Édouard-Dapples 19, Rue Pré-du-Marché 41, Avenue de la Dôle 9, Avenue de France 34, Chemin Auguste-Pidou 8, Chemin de Couvaloup 6. The list
  has the address and the number of plugs: the place along the kerb, and on which side of the street, is a guess, the length is that of the bays there (5 to 5.5 m). `by` in `../props/places.json` says so at each post.

Not entered: Avenue Auguste-Tissot 5 (no sign of it in the street) and Rue de Genève 64 (a private yard). The painted car (1.69 × 0.73 m with its plug) and the green, (88, 150, 90) in the game, come from the photo in the Rue de l'Industrie.
A bay replaces the one painted there before: `bays`, `stalls` and `charging` go together.

## Painted signs: their shapes (`src/world/roads/stencils.js`)

Letters, numbers, arrows, bicycles and the triangle before a school are the town's own stencils, drawn as filled shapes. Shapes come from street photos of 2024 laid flat on the ground; these come
out about a tenth too small, so **sizes come from the aerial photo of 2023**: of every sign the photo at all its places, turned the same way and laid over each other, gives a mean picture in
which 10 cm pixels show 3 cm. The shapes agree with it to 0.87 … 0.96 (correlation), words with their neighbour lines to 0.7 at least. Outer edges, m high × wide:

| sign | size |
|---|---|
| 30 or 20 by itself | 1.27 × 0.70, some with a wider gap 1.27 × 0.86, one of wide digits 1.27 × 1.15 |
| ZONE 30 | number 2.0 × 1.15, word 1.22 × 1.50, their middles 2.10 m apart (2.6 m in three streets, entered as two `words`) |
| BUS (yellow) | 1.08 × 1.42 (45 of 68 measured), 1.24 × 1.62, 1.22 × 1.20, 1.20 × 0.97, 1.22 × 1.87 |
| TAXI (yellow) | 1.21 × 1.87, 0.84 × 1.62, 1.19 × 1.25, 1.16 × 2.67; the I takes only the room of its stroke |
| ECOLE, triangle | 1.57 × 2.00; 6.1 × 2.6, its base 1.75 m beyond the middle of the word. The children are left out: the road shows |
| place names | 1.22 high, 0.35 m a letter |
| lane arrows | 6.4 long; a turn leans out of its lane; beside a straight arrow it is a small one low on the shaft |
| bicycle, small arrow | 1.0 × 1.05, it rides to the left; the arrow 1.6 m before it, 1.0 × 0.34 |

Then every shape was looked for along all streets, both ways (normalised correlation; a hit needs 0.7 or more and was looked at): 149 signs were not in the survey, among them sixteen triangles, 52
numbers, ten ZONE 30, 37 lane arrows and six BUS; thirteen had the wrong kind (an arrow straight on that turns, a 20 that is a 30, NEUCHATE for NEUCHATEL), and 75 small arrows fork or turn. Those
of the survey stand where the fit puts them if it is good (0.75), else as before: under a tree, on a street painted since 2023 (street photos).
