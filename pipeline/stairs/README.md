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

Steps: `step_count` of OSM when it gives risers of 11 to 21 cm, else risers of 16.5 cm. Handrails only where OSM has them; a railing stands
wherever the drop is over 1 m. `sub`: the end that leads to a subway; its end wall gets an opening 2.2 m high and as wide as the flight, with a dark
recess of 1.6 m behind it unless the flight has `tube` (then the passage behind it is somebody else's).

Where ways meet a flight (`build.py`, from `roads.json`): `open` a path joins from the side, no wall and no railing there (where both share a node of the map,
the ground on that side takes the level of the treads, whatever the survey says); `nowing` a path passes an
end, no wall across it; `gap` a bridge spans the flight or a path runs on its very edge, no railing; `shut` the pit ends at a wall.

Streets and paths are cut along the openings when they are drawn (`emitPatch` in `src/world/roads/build.js`); squares keep whole triangles in the cells
beside one (`fit_areas.mjs`), and the step between two pieces of ground is closed by upright faces (`src/world/terrain/geometry.js`).

Two flights and the landing between them on one line are one flight here (`with`: the other ways; by_hand.json, Escaliers des Grandes-Roches, w19): the survey had read
the terrace beside the upper one for its treads. Terraces and ledges beside it that the 2 m grid cannot hold are `solids`.

Handrails end 0.4 m past the last step (`stepped` in `src/world/stairs/mesh.js`): a flight's line often runs on level into the street, and the rail ran on with it.

Check: `node tools/stairs-audit.mjs` (treads, gaps and missing walls against the laser), `node --test test/stairs.test.js`.

The eight flights of the Quai de Belgique (ids 339388434, 339388436 and 1201 to 1206) come measured from `pipeline/shore/traced.json` (`quaysteps`), not from the survey here.

Two flights OSM has with a level or layer below the ground, so that they are no ways of the game (`by_hand.json`, w19): 316390413, 26 steps at the Flon beside the street over the
passage (at the foot one turns left into the yard, the passage itself is not built), and 1338000728, 17 steps at Les Jordils from the way out of the subway. `test/flights.test.js`.
