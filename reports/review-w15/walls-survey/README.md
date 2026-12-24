# Next step: every wall from the half-metre survey

State: tried on 23 December 2026, not in the game. `survey-walls.patch` applies to the pipeline of this commit (it may need a
hand where the lines have moved since).

**Idea.** Today `pipeline/walls/cliffs.py` looks for walls in the 2 m ground of the previous build, and the ground is then
fitted to these walls. So the two still move a little with every build, and a wall stands up to a metre off its real place.
The half-metre survey (`pipeline/terrain/surface.py`, `bare`) shows every wall as a sharp step at its true place, and it never
changes. The patch
- traces the walls there (`survey_lines`, 5 seconds for the whole map),
- tells the ground step about them (`fixed_walls.py`), so that each path keeps the level of its own side,
- gives the ground's vertices beside a wall the level of their own side (`FixedWalls.levels`).

**What it gave.** Checked on the aerial photo at eight places, the lines lie within a few decimetres of the real walls. Paths
more than 25 cm off the survey: 1.5 km down to 1.4 km of 161 km.

**Why it is not in yet.** Many paths are mapped up to a metre beside their real place. They now cross walls they run along in
reality, and get a step there: 78 paths with a step over 60 cm instead of 46. The walls also grow from 23 to 51 km (70 to
168 KB), many of them in back gardens.

**What is missing.** Move the paths to their own side of the wall first (the street data, `pipeline/roads`), keep a wall whole
where a path only touches it, and leave out walls nobody can see from a path.
