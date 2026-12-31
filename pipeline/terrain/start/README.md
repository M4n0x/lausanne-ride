# What the ground is built for

Outlines of houses, bike stations, parked cars and trees as `rebuild.sh ground` finds them at its start. All of them are built after the ground
and follow it a little. When every run took them from the run before, ground and houses chased each other: each rebuild gave the other one of two
grounds. So this folder holds one state of them (`../start.py` puts it in place).

After a change of houses, stations or parking places: rebuild, then `.venv/bin/python pipeline/terrain/start.py --take <x>,<z>,<metres>` for each
place, then rebuild once more. `start.py` names the houses that no longer match, and `test/terrain-start.test.js` fails when a large one does not.
A hand-made house whose walls replace a part of the survey's outline is marked `"stands"` in `../../buildings/collider_patches.json`: to the ground it
is still there, and `--take` keeps the outline it had.
