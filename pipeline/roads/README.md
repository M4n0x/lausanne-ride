# Roads pipeline

Streets, paths, squares, steps and bridges for the `roads` layer.

Widths, kerbs, pavements and paint are measured, not guessed: [SURVEY.md](SURVEY.md) says from what, how, and what the file
`street_survey.json` holds.

## Regenerate

```sh
# from the repo root; needs data-raw/osm/osm.json, data-raw/overture/segment.geojson
# and the baked terrain (public/data/terrain/height.bin + meta.json)
.venv/bin/python pipeline/roads/build_roads.py      # ~3 s
node --test test/roads.test.js test/streets.test.js  # contract + Grand-Pont + budget checks
```

Re-run it whenever the OSM extract **or the terrain heightfield** changes (bridge deck heights,
approach decks and the draped square triangulation are computed against `height.bin`).

## Inputs

- `data-raw/osm/osm.json` — Overpass `out body geom`. Primary geometry: every `highway=*` way with a
  node inside the core area (+10 m), trimmed to the contiguous node range near it.
  WGS84 → LV95 with pyproj (EPSG:4326 → 2056), then `x = E − 2538250`, `z = 1151750 − N`,
  rounded to 0.1 m *before* any height is sampled (so consumers see exactly what was checked).
- `data-raw/overture/segment.geojson` — matched to OSM ways through `sources[].record_id`
  (`w<id>@<version>`). Used to fill missing `name` / `surface` / `width` and to cross-check
  bridge/tunnel flags and classes (counts in `reports/roads/pipeline.json` → `overture`).
- `man_made=bridge` outlines (Grand-Pont, Pont Chauderon, Pont Charles-Bessières, Pont Marc-Dufour…),
  `place=square` outlines, buildings (for the paved "canyon fills"), railways (pier placement).

## Outputs (`public/data/roads/`)

| file | what |
|---|---|
| `roads.json` | ARCHITECTURE §6. All highway ways incl. footways/steps/tunnels (flagged). `nodes` = OSM node ids, `pts` = local x,z (0.1 m), bridges carry `ys` (deck heights per node). Extra optional fields: `area`, `indoor`, `footway` (`sidewalk`/`crossing`/`traffic_island`), `marked` (crossings), `lanes`, `stepCount`, `laneMarkings:false`. |
| `render.json` | render hints: footways lying in paved squares (`inSquare`), steep lift/stair stubs on bridges (`lift`, not drawn). |
| `bridges.json` | `structures[]` (deck stations `x,z,y,uL,uR`, style `arch/beam/foot/low`, piers, arches) and `decks[]` for the collision world (structure decks with outer railings, per-way riding decks, short approach decks). |
| `areas.bin.gz` | paved squares, pre-triangulated by intersecting the area polygons with the terrain grid triangles (A,C,B)/(B,C,D) → exact drape. int32 header `[groups, (mat, nVerts, nTris)…]`, then per group int16 x,z × 20 and uint32 indices. |

Report: `reports/roads/pipeline.json` (counts, Overture contribution, every bridge chain with ends,
clearances, approach decks).

## Bridge heights

1. Bridge ways are chained end-to-end (same name, same road/foot class, exactly two chain ways at
   the joint).
2. Chains are solved in priority order (primary → … → footways, longer first). The deck is linear in
   arc length between the two chain ends. An end takes
   - the deck height of an already solved bridge if it lands on one (T-junctions such as
     Passerelle Lucy-Dutoit / Passerelle du Grand-Pont on Grand-Pont), else
   - the terrain height of the end node, unless the 2 m DTM puts the valley cliff right on that node
     (|h(node) − h(3 m along the joining street)| > 0.6 m): then the street's height 3 m back is used
     and a short flat *approach deck* bridges the cliff (Grand-Pont SE end, Chauderon, Bessières…).
3. Nodes are clamped ≥ terrain + 5 cm; ways lying on a `man_made=bridge` outline are snapped to that
   structure's deck so carriageway and pavements agree.
4. Piers: evenly spaced (arch 11.5 m, beam 24 m, footbridge 16 m), spacing/phase searched to keep
   them off the streets and railway tracks underneath. Grand-Pont gets stone arches between piers.

### Surveyed decks (Wave 16)

`deck_survey.json` holds the deck line of 46 bridges, read from the classified laser points of swissSURFACE3D 2025. For
these the solver above does not run: `surveyed.py` sets plan and heights, `build_roads.py` builds one structure per straight
piece (`exact`: the riding deck is as wide as the slab), and a node shared with a street more than 1 m above or below gets
split, so no route climbs from one to the other. An end can be a `door` or a `gate`: a wall, drawn and solid. `solids` in
`bridges.json` are lift towers beside a deck. 26 more bridges were measured and left as they are (`confirmed`).

To add or correct one, look at its points from the side, enter the line in `DECKS` of `deck_survey.py`, run that and rebuild
the ground and the streets. `test/bridges.test.js` fails when a deck leaves its line by more than 0.25 m. Decks that ran
through a drawn building need `pipeline/buildings/deck_cuts.mjs` and an entry in `collider_patches.json`.

## Places as they were before building works (w19)

`older.py` with `gare_2020.json`: the Place de la Gare of spring 2020, put in for every step that reads the map. See the end of [SURVEY.md](SURVEY.md).
`tunnel_2024.json` does the same for the Place du Tunnel since June 2024: the bus drive across the gravel field is gone, the aisle of the car park ends before the deck,
the pavement passes the kiosk and goes round the planter that narrows it, the street before the restaurant is limited to 30 km/h.

## Wave 5: photoreal surfaces

```sh
.venv/bin/python pipeline/roads/materials.py   # Poly Haven CC0 1k maps (cached in data-raw/roads-real/) -> public/data/materials/road-*/
.venv/bin/python pipeline/roads/busstops.py    # OSM bus stops (Overpass, cached) -> public/data/roads/busstops.json
```

Sets (2.2 MB total, loaded 1 s after `ready`, packed into two texture arrays in `src/world/roads/pack-worker.js`):
asphalt_01, concrete_pavement (sidewalks), gravel_floor, cobblestone_floor_08 (setts), granite_tile (steps, curbs,
bridge stone), old_planks_02 (surface=wood). Albedo is recalibrated in the shader to real-world means (`TARGET`).
Curbs: `planCurbs` / `curbRun` in build.js (granite, 0.13 m, where sidewalks or squares meet carriageways;
`ctx.roads.curbs` for traffic). Drains and manholes are two instanced decal meshes. `?nopbr` keeps the flat colours.

## Wave 6: named bridges and lawns

`build_areas` cuts the lawns and beds out of the squares: `pipeline/cover/lawns.json`, measured (pipeline/cover/README.md). After a re-cut, rerun the grass
mask, which reads areas.bin.gz.

Named bridges (`src/world/roads/bridges.js`; `bridgeLayout` is shared by the renderer and the colliders):
- Grand-Pont: 19 round arches with 7.2 m openings, dark ashlar, impost and coping bands, a 2022 concrete deck
  slab, and the 1892 cast-iron balustrade (procedural, dithered, its own `roads:iron` mesh).
- Pont Chauderon: segmental concrete arches of 28.75 m on masonry piers, a spandrel arcade and a dark railing.
- Pont Bessières: an olive steel arch with 5 ribs, lattice posts, masonry abutments and four obelisks.
  The arch and the underside of the deck: `src/world/roads/bessieres-arch.js` (wave 28, report 155), after four photographs of May 2020 from Wikimedia Commons whose cameras were fitted to the laser of 2025: line of the ribs,
  posts every 4 m, one diagonal per field, web closed over the middle 32 m, bars in a zigzag between the ribs, two gangways, ochre plates under the pavements. The north pier over the Escaliers des Grandes-Roches:
  `bessieres-pier.js`, planes through the points of the laser, stones with rough faces (`src/world/walls/rockface.js`), white paint at its foot (`PAINTED`: concrete without boards or streaks). Colours were measured
  against that paint and against the bare concrete of the metro's bridge, never by eye: in the shade under a blue sky the olive looks grey.
  What stands on its deck is in `src/world/roads/bessieres-top.js` (wave 28; laser of 2025, street photos of 2017 from KartaView, CC BY-SA 4.0): the
  railing of upright steel bars that leans in over the pavement, its posts every 3 m, flat rail and two tubes; the obelisks piece by piece with a block of
  stone on either side; the same railing along the pavement beyond them and the gate pillar of the school. The bars are one surface per field: `index.js`
  (`ROAD_IRON`, pattern in `info.w`) works out per pixel how far a look shifts on its way through them, so the railing is open from in front and closed at a flat angle.
- Pavements on bridges have a surface like all others (`pavement.js`: asphalt, unless measured otherwise).

New sets: road-ashlar (castle_wall_slates) and road-concrete (concrete_wall_008), both CC0 from Poly Haven; the
set total is 3.1 MB.

## Wave 7: slab squares and Swiss road markings

```sh
.venv/bin/python pipeline/roads/build_roads.py                # squares: setts / slabs / gravel / asphalt from the OSM surface
.venv/bin/python pipeline/roads/markings.py                   # -> public/data/roads/markings.json.gz
node pipeline/roads/paint_ends.mjs                            # lines that run up to 3.5 m onto a pavement end at the kerb (changes markings.json.gz, so always after markings.py)
```

Area material now follows the OSM `surface` tag:
- `sett`, `cobblestone` and the like give setts.
- `paving_stones` and `concrete` give slabs. Pedestrian areas and untagged squares default to slabs.
- `gravel` and `fine_gravel` give gravel.
- `asphalt` gives asphalt.

Before this change, every pedestrian area was drawn as setts.

Cobbled streets are paved from house to house. A mapped house that is drawn ends where the drawn one does (w19): the map has many of them up to 3 m further out in the street.

A surveyed pavement ends at the face of a wall drawn along it (`street.at_walls`, w19): 397 m of it reached in under a wall and climbed on to the ground behind.

Where areas overlap, setts win over slabs, slabs over gravel, and gravel over asphalt.

`CURATED_SQUARES` adds outlines that OSM lacks. Place de la Navigation was traced from the orthophoto and runs from the lawn strips to the quay edge. Riponne is drawn as slabs.

Slab vertices carry the course direction: the long side of each square's minimum rotated rectangle. It is stored as a trailer after the groups in areas.bin.gz (`ANG1` + uint16 per slab vertex), and older readers ignore it.

The shader (kind 13) draws the slabs:
- 0.6 m courses with slabs of 1.2 m and 0.9 m.
- Each slab shows the inside of one granite block, so the texture's own joints never appear.
- A tone per slab, dark joints filled with grime, stains, an occasional cracked slab, and a slight tilt per slab.

The markings follow SSV chapter 6 (diagrams and photos in reports/roads/ref/, sources.json):
- 6.17 yellow zebras at crossing nodes.
- 6.03 lane lines (they replace the renderer's own centre line on those ways).
- 6.08 bus lanes with BUS.
- 6.09 cycle lanes with a bicycle.
- Parking bays along a street only as measured (since wave 18), plus parking_space outlines.
- 6.10 stop lines at signals.
- 6.13 shark teeth and 6.14 triangle where a minor road meets a main road.
- 6.06 arrows from turn:lanes.
- "ZONE 30" gateways, in the middle of the kerbside lane as painted (an untagged one-way street has two lanes only from
  6.5 m), never across a lane line.
- A marked crossing way that runs inside one car park (> 12 m): a walkway of 1.8 m bars over the whole lot, way id 0.

- Lines in the ground of the museums' square by hand (`museum_square.json`, w30: colour, width, points): old rails flush with the asphalt, bands of pale concrete, steel strips, gratings beside the yellow strips,
  sills in the old arches, the edge of the gravel before the art museum. Colours `rust`, `pale`, `ochre`, `grate`, `steel`: `PAINT` in `src/world/roads/markings.js`.
- Ways that are only a line on the map (`GIVEN`, `DRIVES` in `yard_paths.py`): no asphalt of their own is drawn on a square that is one surface.

Glyphs keep clear of crossings, stop lines and each other. Everything goes into the existing `markings` group, so there are no new draw calls, and it wears through the road shader. The renderer is src/world/roads/markings.js, which uses a stroke font and polygon arrows draped on the heightfield.

### Edges, ends and openings of decks (Wave 17)

Tables in `build_roads.py`, read off the 2025 surface survey and the aerial pictures:
- `DECK_EDGES`: left and right edge along the axis of the Grand-Pont, the Pont Chauderon and the Pont Bessières. Their mapped
  outlines are turned by a degree and end askew: the decks were up to 3 m too narrow.
- `OPEN_EDGES`: stretches without a railing, where the ground beside the deck is level with it.
- `DECK_ENDS`, `DECK_END_Y`: ends with a fixed height. `DECK_PART`: ways mapped as a bridge past the end of its deck; the rest lies
  on the ground. `ON_GROUND`: mapped as a bridge, but on solid ground.
- `DECK_NOTCH`: a stair that comes up through a deck (Passerelle Lucy-Dutoit). `bridge_fix.split_notched` makes three collision
  decks of it, the railing goes round the opening and is open where the stair starts, and `roundNotch` in
  `src/world/roads/build.js` leaves the paving out.
- `WIDTHS`: ways whose width the survey or the picture shows. `LEFT_OUT`: mapped ways that lead into a wall.

A footbridge that bends does not cross itself: its own path opens no gap in its railings.

Railings have a post at each end of every run, and even bays of about 1.6 m between them.

A footbridge often starts at the node in the middle of a street. `offStreets` in `src/world/roads/build.js` draws its slab and
paving from the edge of the street on, and `fitFootways` ends the path on the other side at its kerb: both lay on the asphalt as
pale wedges.

### Side joints between decks (terrain follow-up)

`bridge_fix.flare_joints` (before `postprocess`): a structure that ends on the side of another deck at an
angle (footbridge `outline/934480365` off the Grand-Pont) is extended back along its axis until its end line
lies on the host deck, and widened on each side over the narrow wedge up to the host's edge. Railing gaps
from deck overlap now use 0.25 m samples, ±0.15 m and a 0.15 m distance; gaps from way crossings are trimmed
to the part next to the way or another deck. Railings therefore open only where the decks really touch.

### Visual QA w9 (surfaces, paint, contact)

- Ground surfaces lie on the heightfield (`build.js` OFF = 0, LV = 1.5 mm per level); the road tiles win
  against the terrain by `polygonOffset` (index.js GROUND_OFFSET = -4), not by a lift: tyres, feet and
  wheels stand on the drawn asphalt.
- Squares missing in OSM: `CURATED_SQUARES`; on top of a building also in `ON_ROOFS`. Direction of the courses as measured: `LAID`. The Place de la
  Riponne is laid in light pavers between bands (`GRID_PAVING` in `src/world/roads/build.js`, w19).
- One surface per spot: `build_areas` cuts carriageways, stairs and skirting paths out of the squares and
  lists paths mostly inside a square in `render.json inArea` (not drawn). Area=yes highways with
  layer > 0 (roof terraces) are skipped. Motor-road widths have a floor (`MIN_WIDTH`).
- Paint is laid last, on the surface actually drawn (`src/world/roads/surface.js` SurfaceGrid); zebra
  bars are clipped to the carriageway. markings.py: ZONE 30 only where one-way traffic enters, stencils
  clear of the gutters and of parking bays, lane lines stop at stop lines, parking bands fit the width.
- Bridge bodies are their own mesh and cast shadows (16 draw calls).

## Wave 15: roads that lie on the ground

`build_roads.py` always does a full run (about 8 s; `--areas-only` is gone, it had stopped working). New steps:
- `CUTS`: stretches of ways that run through a building or out over the lake are cut, with the reason for each. The part
  behind a gap gets a way id from 2 000 000 000 up, cut ends get node ids from 9.1e12 up.
- `fit_areas.mjs`, run at the end: takes the squares off banks steeper than 25 degrees (not off low ones, at most 1.6 m
  from top to bottom: ramps beside steps) and removes the triangles the ground does not need (2 cm). It reads the
  heightfield and the walls, so run `build_roads.py` again after a terrain or wall bake.
- Cobbled streets (`residential`, `living_street`) are paved up to their pavements.
- `CURATED_SQUARES` holds the places OSM has as a line only (Escaliers du Marché: a paved slope with the covered stairs
  beside it). `STEEP_SQUARES` names the ones that really are steep: the 25 degree rule above leaves them paved.

In the game, `src/world/roads/build.js` places the footways first (`fitFootways`): a path pushed off a carriageway keeps
its bends (`easeShift`), and a path mapped along a wall or a drop lies wholly on one side of it (`ledgeShift`). Walkways
over roofs (`buildings/roofways.json`, colliders of the buildings layer) are drawn as pavement decks. Then
`src/world/roads/drape.js` fits every ribbon and disc to the ground. `test/roads.test.js` keeps the road
area under the ground below 300 m2 (4 cm) and 50 m2 (8 cm).

`RESHAPE` in `build_roads.py` (w15): mapped centre lines moved where they ran through an open underpass stair (Rue du
Petit-Chêne, Placette Nora-Gross), a wall, or beside the middle of a narrow trench (slip road at Chauderon, garage ramp at
Montbenon). The stairs themselves (`ways` in `pipeline/metro/wells.py`) are drawn by the metro layer.
Later steps still move such points: `fit_sidewalks()` puts a mapped sidewalk onto the middle of its pavement. Ways in `STAYS` stay as they are, whole; of those in `HELD` (w20) only the points
`RESHAPE` gives them, and the way between two of them (Avenue de la Gare: between the column of the station Mirabeau and the shops, the pavement's middle goes through two trees).

**Tunnels one can ride through** (`tunnel_grades`): a tunnel way that runs along a `barrel` of the walls layer
(`pipeline/walls/README.md`) lies on its floor and is drawn like a deck. In a wide one (Fraisse) the pavement beside the road does too. Every mouth, open or closed, is listed in
`render.json` `mouths`: there the asphalt eases from the mouth's level to the ground over 6 m, and a junction right at the
mouth is a level disc. So run `build_roads.py` after `pipeline/walls/build.py`.

## Wave 19: lines that ran inside a house

`fronts.py` (last step of `select_ways`) moves the ways listed beside a closed front in `pipeline/buildings/overhangs.json` to 0.75 m off the
wall (the bike needs 0.45 m), or to the middle where a neighbour stands closer, and takes them round corners. Measured streets
(`street_survey.json`) and surveyed decks stay. `--as-mapped` leaves it out (for `overhangs.py`).

## Decks placed by hand (w19)

`deck_west.py` holds the ramp, the gallery and the escalators of the hall at the Place Chauderon in the form of `deck_survey.json` (`surveyed.py` joins the two); the laser's ground points leave the ramp
out, its heights come from the unclassified points. `deck_west.DROP`: a way that would climb through the upper floor. What stands around them (canopy, tables) is the layer
`src/world/chauderon`.

## Paths clear of walls and houses (`off_walls` in `street.py`, w19)

A path whose line runs closer to a retaining wall than half its width, or through the corner of a house, moves aside for those metres, at most `ASIDE`. Between two walls or
houses that leave less room than that it takes the middle. A pedestrian street or a driveway only moves clear of houses. A path that cuts the corner of a house by up to `HOUSE_CUT` goes round it; one that leads deeper into it is a passage and stays. Points placed by hand (`RESHAPE`) stay. Nodes shared with a street stay where they are.
Nodes the map puts beside the thing they stand for (a bridge's pavement 2 m short of the abutment) are in `SURVEYED_AT` or `RESHAPE` too; a surveyed deck has its own points in `deck_survey.json`.

- Gaps between carriageways that meet (`wedges.py`, w19): holes of less than 9 m² between streets, with and without the junction discs and pavements, become asphalt
  in `areas.bin.gz`; before, bare ground showed there as a rough triangle in the junction. Larger ones may be lawns and stay.
- Pedestrian streets with a paving of their own (`OWN_PAVING`, `AS_SEEN`, `ROWS`, `SEAM`, w19): the fills from wall to wall reach 14 m, and setts win over every other
  paving, so streets of slabs or asphalt lay in the setts of the next street. The streets listed there (map and aerial photo agree) keep theirs up to half way to the next one.
  `ROWS` are laid in rows of small pavers (`ROW_PAVING` in `src/world/roads/build.js`). Their tones are the rows with a seventh number in `square_tones.json`, set by hand.
- Asphalt areas are cut out under the pavements of the streets beside them, as they were under their lanes (w19): 4000 m² lay twice and came through in dark shards.
