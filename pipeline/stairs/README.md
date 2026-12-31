# Stairs in the open

`public/data/stairs/stairs.json`: every flight that lies in the open, as measured. The game cuts its opening out of the ground and draws treads, sides,
walls across the ends and rails (`src/world/stairs/`); the bicycle, people and the robot ride on the line through the middle of the treads
(`Heightfield.getHeight`). The format stands at the top of `src/world/stairs/pits.js`.

| file | what |
|---|---|
| `survey.py <folder>` | measures all `highway=steps` in the laser points of 2025 (`pts.npy`, `cls.npy`, `off.npy`) → `survey.json`: profile with landings, ground on either side, parapets, width, true line. About 6 s. It measures from the lines as mapped, but `build_roads.py` puts the ways on the true lines `p` (`on_flights`): to measure all again, first empty `survey.json` (`{}`) and run `build_roads.py`. |
| `survey.json` | the measurements (committed: the points themselves are too big) |
| `by_hand.json` | places the laser cannot show alone, each with its reason (`why`): the round well at Port-Franc, flights down to subways, flights at house doors that OSM does not have (ids 101 to 112, and 347599917 at a school), and the broad flight down to the hall of CHUV: ten strips side by side (1131 to 1138, 1559273832, 1559273833), 6 to 15 steps each because the pavement above climbs. `row` names the sides where the next strip lies: no edge and no wall there. `sides`: single values beside a surveyed flight where the survey took the yard below for its side: `set` = [side, first value, last value, level] |
| `widths.py <folder>` | flights that are narrower than the survey says, because a terrace or street beside them lies level with the treads → `widths.json` (w19); the pit would otherwise swallow the path beside them |
| `survey.py <folder> --sides` | after `build.py`: reads the ground beside every flight again, right beside the width it is drawn with → `sides.json` (w19); then `build.py` once more. The first look went up to 2 m further out, and a bank from there lay over the lowest treads |
| `build.py` | all three + tags of OSM → `stairs.json`. After `build_roads.py`, before the walls. |
| `clear.py` | takes retaining walls out of the openings; called by `pipeline/walls/build.py` (alone: `--stairs`) |
| `ground.py` | the 2 m ground beside a flight on the surveyed level of each side, the ground before both ends on its first and last step; last step of `condition_corridors.py` |
| `paths.mjs` | called by `ground.py`: paths that pass a flight at its side or its ends get one even slope, measured with the height function of the game itself (it sees the cells cut by an opening). Streets, cells at a wall and the shore stay as they are; where several paths pull at one vertex it takes the mean. A sample that hardly hangs on a free vertex does not move it, and where a stretch comes out less even than it was its vertices go back |

`hall` (with `shut`): the end is open up to the slab of the terrace over it, no wall and no collider there; another layer builds the room behind (flight 114,
Bessières, w19). The wall over it has `o: 2` (`ROOM_BELOW` in `pipeline/walls/build.py`): it ends in the air and the ground draws no face under it.

`own`: another layer draws the flight, here is only the opening and the level; with `bare` it draws the level pieces between the steps, too
(Galerie Saint-François, id 345573044: one line from front to front, `src/world/galerie`).

Left to the roads layer, which lays steps over the ground as before: flights under a roof or trees (not seen), level in the survey, or steeper than
a flight can be (a wall beside a wrongly mapped line). `build.py` prints how many.

The walls beside the steps are drawn as a builder makes them, not as the 2 m ground runs behind them (w28, report 155; `src/world/stairs/coping.js`): their top is in few straight pieces,
in space or along the steps, dips and notches up to 1 m deep and 5 m long are filled, and where the ground behind falls off within one cell the wall stays up to its end and ends upright (448 places; in the
laser of 2025 there are ends of that kind and sloping ones, neither is the rule). A railing on it ends there with a post, is at least 1.5 m long where its wall is (a scrap of 50 cm looks like a
ladder; none at all for less than 1.3 m of drop over a step or two), and a handrail changes from the wall to posts where the wall gets lower than the rail. An opening of a step's width (`GAP`) is closed.

Steps: `step_count` of OSM when it gives risers of 11 to 21 cm, else risers of 16.5 cm. Handrails only where OSM has them; a railing stands
wherever the drop is over 1 m. `sub`: the end that leads to a subway; its end wall gets an opening 2.2 m high and as wide as the flight, with a dark
recess of 1.6 m behind it unless the flight has `tube` (then the passage behind it is somebody else's).

Where ways meet a flight (`build.py`, from `roads.json`): `open` a path joins from the side, no wall and no railing there (where both share a node of the map,
the ground on that side takes the level of the treads, whatever the survey says); `nowing` a path passes an
end, no wall across it; `gap` a bridge spans the flight or a path runs on its very edge, no railing; `shut` the pit ends at a wall.
A path that shares the last node of a flight with it and comes to that end aslant opens only the last two steps (0.36 m); further along the ground beside the steps stays as
surveyed if it lies between that end and the treads, or as set by hand (`sides`). It was lifted to the treads: a heap of asphalt before the wall of the stairs (Rue de la Grotte, w19).

Streets and paths are cut along the openings when they are drawn (`emitPatch` in `src/world/roads/build.js`); squares keep whole triangles in the cells
beside one (`fit_areas.mjs`), and the step between two pieces of ground is closed by upright faces (`src/world/terrain/geometry.js`).

Two flights and the landing between them on one line are one flight here (`with`: the other ways; by_hand.json, Escaliers des Grandes-Roches, w19): the survey had read
the terrace beside the upper one for its treads. The path over a landing that is a block of its own belongs in `with` too: it was drawn on the ground 4 m below (w20). Terraces and ledges beside it that the 2 m grid cannot hold are `solids`;
with `h`, the heights of its four corners (the two at the foot first), a solid has a leaning face instead of a level top (w20: the walls under the metro's bridge at the Avenue Edouard-Dapples); with `stone` it is of squared stone, else of concrete.
Behind such a face the ground steps along a `hidden` wall of `pipeline/walls/yards.json` (or `BEHIND_FRONT` in `build.py`), and `STREET_SKIP` there keeps the rule from putting an upright wall into it.

Where a flight ends at such a block (w20, the Grandes-Roches again, report 155: five flights that turn round landings of concrete), the block carries the step and the ground
beside it stays at its own level: `landing` in `src/world/stairs/pits.js` finds a solid 0.3 m before the end and leaves the corners of the grid there alone. Without it the
ground was pulled up to the treads, a heap of ivy at every landing. The same holds in the last step of the bake (`pipeline/stairs/ground.py`): an end that leads to such a block no longer
moves the ground. Beside a flight the ground is cut off 6 cm under the landing (`corners` in `pits.js`): a sliver of the terrace, 6 cm wide and 7 m high, stood in the corner.

These stairs are drawn by one model since w28 (`src/world/hero-palud/roches.js`, numbers and colliders in `roches-plan.js`; report 155 again: walls, railings and ground of three layers stood in each other).
Its flights and landings stay here for the opening in the ground, the ways and the riders, with `own: 1` (another layer draws them), `bare` and `nowing`; the walls of the model are in
`pipeline/walls/yards.json` with `"model": true` for the cut in the ground, and `clear.py` leaves such walls whole where they cross an opening. Under the stairs the corners of the grid lie on the level of
the yard (`path_levels.json`, `hand`). `test/grandes-roches.test.js`: every measured face, and that no ground shows before or through any of them; `test/bessieres.test.js`: the pier beside them. Flight 153: the six steps, 12.4 m wide, before the
music school at the Rue de la Grotte (report 152).

`ends` in `by_hand.json` (w19) mends the ends of surveyed flights, each entry with its reason: `edge` = [left, right], m from the line to either edge of the
treads (a flight measured too wide swallows the wall beside it); `start` / `end` = points put on before the first or after the last, [m further out, m higher or
lower than that end]: the level place before the steps, or steps the map leaves out; `cut` = m taken off; `shut` as above; `tone` = [r, g, b], the colour of the treads against the common stone (also in a flight of `flights`). After that the ground before an end is
right by itself; where the 2 m grid still puts a corner on the wrong level it is set in `pipeline/terrain/path_levels.json` (`hand`).
Check: `node tools/stair-ends.mjs`, `test/stair_ends.test.js` (the ends that are right as they are stand there with the reason).

Level ends and streets (`off_streets` in `build.py`, w20): a mapped flight goes on to the middle line of the street it leads to; its level end stops where the
street with its pavements begins, half a metre after the last step at the earliest. Flights whose ends are set by hand, and ends with a wall or a drop beside
them, stay as mapped. A level end has no stone edge where the ground beside it lies within 0.2 m of the treads (`openAt` in `src/world/stairs/mesh.js`).

Handrails by rule (`by_rule` in `build.py`, w19): more than five steps, a side open, 6 m wide at most, and OSM says nothing about a handrail: one on that side, on
the lower one of two. `handrail=no` stays without. `rail: 1` (by_hand.json) = the handrail was seen there though people step in from that side.

Handrails end 0.4 m past the last step (`stepped` in `src/world/stairs/mesh.js`): a flight's line often runs on level into the street, and the rail ran on with it.

`steel: 1` (by_hand.json, w20): an open stair of gratings, the ground goes on under it. The laser sees that ground and not the steps: such a flight needs its heights by hand (the
way up to the garden over the Rue Pierre-Viret, 342163964, had five steps and ended before a bank).

Check: `node tools/stairs-audit.mjs` (treads, gaps and missing walls against the laser), `node --test test/stairs.test.js`.

Four stairs that ran along a wall and were mapped beside it, on level ground (`by_hand.json`, w19, ledges): 342973172 (825, -1428), 706341384 (239, -1043), 329827200 (800, -1319) and
1374864811 (-1179, 185). The laser of 2025 shows their treads; the way is put on the flight in `RESHAPE` and `STAYS` of `pipeline/roads/build_roads.py`.

The ten flights of the Quai de Belgique (ids 338980868, 338980869, 339388434, 339388436 and 1201 to 1206) come measured from `pipeline/shore/traced.json` (`quaysteps`), not from the survey here.

Two flights OSM has with a level or layer below the ground, so that they are no ways of the game (`by_hand.json`, w19): 316390413, 26 steps at the Flon beside the street over the
passage (at the foot one turns left into the yard; the passage is `flon-weg` in `pipeline/subways/subways.json`), and 1338000728, 17 steps at Les Jordils from the way out of the subway. `test/flights.test.js`.

Rows of seats are flights, too (w19, sports ground at Vidy, ids 141 to 144 in `by_hand.json`): as wide as the bank, a row 0.8 m deep and 0.8 m high as one step.

`calm` in `build.py` (w19): one station of the ground beside a flight that stands out more than 0.8 m from both its neighbours takes the level of the nearer one; the
survey had hit the edge of a wall there, and cheek and railing folded down into the slot. Flights by hand are left as they are written.

Stair in the arcades of the museums' square (1083132614, w30): five flights of nine steps between two walls, from the laser of 2025 (axis within 3 cm); `own` and `bare`, `src/world/hero-palud/arcades.js` draws it and
`arcadesPool()` of its plan opens the ground.

Forecourt of the Olympic Museum (`by_hand.json`, w19, report 122): four flights in their true width (1494542518, 151, 1494542504, 1202852499); the survey had drawn three of them as one strip and
two 2.2 m wide. 151 is no way of the map. The mapped steps 339247312 in the lawn beside them are a meadow today (`LEFT_OUT` in `build_roads.py`). `test/olympic-court.test.js`.
