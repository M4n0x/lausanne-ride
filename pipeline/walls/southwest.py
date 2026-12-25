"""Walls in the south-west of the map placed by hand on the classified laser points of 2025 (w19). build.py joins them to its lists (join()).

`southwest.json`: name -> [x, z, ground at its foot, ground on top] along the face, the low side on the right. Each stands for a sheer step
that the rules drew at the wrong place, with the levels of the other side, or only in part: they stop a point or two before a corner, a
stair or a house, and past such an end the ground ran down as a cone or a pit. The faces were followed on the ground points themselves, half a metre at a
time: the place across the line where the medians of the points 0.1 to 0.8 m on both sides differ most."""
import json
import os

from even import straight

WALLS = {name: straight(q) for name, q in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'southwest.json'))).items()}      # (the raster of the points is no bend)
PARAPET = {'sw-charmettes', 'sw-fraisse-cour-o', 'sw-fraisse-cour-e', 'sw-treyblanc'}      # a street above, with a parapet as before
MOVED = {67397890}                                                         # the mapped line they replace
# the steps up from the Chemin de Fontenay, mapped half on that wall: in the middle of the steps the laser shows (node -> x, z)
NODES = {13943204447: (-1233.05, -385.75), 13943204448: (-1230.95, -395.55)}


def join(spots, drops, exact, fine, levels, moved):
    """Adds the walls to the lists of build.py."""
    for name, pts in WALLS.items():
        (drops if name in PARAPET else spots).append((name, [p[:2] for p in pts]))
        levels[name] = (tuple(p[2] for p in pts), tuple(p[3] for p in pts))
    exact |= set(WALLS)
    fine |= set(WALLS)
    moved |= MOVED
