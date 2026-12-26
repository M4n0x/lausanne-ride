"""Walls of the railway along the Rue du Simplon, south of the station, on the ground points of the laser of 2025 (w19, reports 114, 115).

`simplon.json`: name -> [x, z, ground at its foot, ground on top] along the face, the low side on the right. From the street a wall of 6 m up to a level
ledge (443.42 m, 3 m wide), behind it a second one up to the old platform 5; for 22 m at the footbridge the ledge is gone and one wall goes all the way up.
Then the side of the building yard, the arches of the viaduct over the Place des Saugettes, and the edge of the old platform along track 9.
build.py joins them to its lists (join()); they replace what the west and south-west modules had there."""
import json
import pathlib

WALLS = {n: [tuple(q) for q in p] for n, p in json.loads(pathlib.Path(__file__).with_suffix('.json').read_text()).items()}
STONE = {'simplon-viaduc-o'}        # rubble, on the photos; the others are concrete
CONCRETE = set(WALLS) - STONE


def join(spots, exact, fine, levels):
    """Adds the walls to the lists of build.py."""
    for name, pts in WALLS.items():
        spots.append((name, [p[:2] for p in pts]))
        levels[name] = (tuple(p[2] for p in pts), tuple(p[3] for p in pts))
    exact |= set(WALLS)
    fine |= set(WALLS)
