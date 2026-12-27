"""Walls of the old town and the north-east where they stand (w19), measured on the classified laser points of 2025. build.py joins them to its own
lists (join()).

The rules had found most of these walls, but 0.5 to 3 m off: 'cliff' lines follow the 2 m grid, 'street-…' lines keep clear of the ways and stop where a mapped
footpath lies on the step, and mapped lines are a metre off. The ground is cut along a wall, so beside each of them lay a ditch or a row of cones, and
where a line broke off, a jagged bank. `trace.py` follows the face itself from a seed (east_seeds.json) and writes the stretches the game had wrong into
east_faces.json: (x, z, ground at its foot, ground on top), the low side on the right. A path mapped on such a wall moves aside (roads/street.py off_walls).

The south-east (x > -260, z > -520) and the west (x < -250) have the same: south_seeds.json -> south_faces.json, west_seeds.json -> west_faces.json. Their seeds are
the places within 7 m of a public way where the game's ground was more than 0.5 m off all the laser shows within 0.75 m, along a step of a metre or more.

low_faces.json: garden walls and kerbs of beds 0.45 to 1.5 m high in the whole town, a level step in the laser points no wall of the game stood at
(README.md, "Low walls")."""
import json
import os

from even import straight

HERE = os.path.dirname(os.path.abspath(__file__))
FILES = [os.path.join(HERE, n + '_faces.json') for n in ('east', 'south', 'west', 'low')]
FACES = {n: straight(q) for f in FILES if os.path.exists(f) for n, q in json.load(open(f)).items()}      # (the raster of the points is no bend)
FACES.update(json.load(open(os.path.join(HERE, 'east_hand.json'))))      # read off the points by hand: steep rock, a raised bed, what no trace could follow
MOVED = {126631717}        # mapped walls that are not there (Avenue de Riant-Mont: level ground beside a path)


def join(spots, exact, fine, levels, moved):
    """Adds the walls to the lists of build.py. guarded() gives them their railings, as to a wall found by rule."""
    for name, pts in FACES.items():
        spots.append((name, [p[:2] for p in pts]))
        levels[name] = (tuple(p[2] for p in pts), tuple(p[3] for p in pts))
    exact |= set(FACES)
    fine |= set(FACES)
    moved |= MOVED
